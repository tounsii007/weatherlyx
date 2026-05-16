import { JwtService } from '@nestjs/jwt';
import { UnauthorizedException } from '@nestjs/common';
import { describe, expect, it, beforeEach, vi } from 'vitest';

import { AuthService } from '../../src/auth/auth.service.js';

/**
 * Refresh-token rotation contract:
 *   - Issuing a token also writes its hash into refresh_tokens
 *   - Refresh succeeds when (jti, hash) match and used_at is null
 *   - Refresh marks the old token as used_at and issues a new pair
 *   - Reusing an already-used token revokes ALL of the user's refresh tokens
 *   - Refresh fails when token was revoked
 *   - Wrong token type (access) is rejected
 *
 * We mock the postgres tag-template with a Proxy that records every SQL call,
 * so the test never needs a real database.
 */
class FakeDb {
  // capture every parameter the service passes to sql``
  calls: Array<{ strings: TemplateStringsArray | string[]; args: unknown[] }> = [];
  // queue of replies for the next N selects
  replies: Array<unknown[]> = [];

  query() {
    const sql = (strings: TemplateStringsArray | string[], ...args: unknown[]) => {
      this.calls.push({ strings, args });
      // return whatever's next in the queue; default to []
      return Promise.resolve(this.replies.shift() ?? []);
    };
    return sql as never;
  }
}

const jwt = new JwtService({
  secret: 'access-test-secret',
  signOptions: { expiresIn: '15m' },
});
const refreshSecret = 'refresh-test-secret';
process.env['JWT_REFRESH_SECRET'] = refreshSecret;
process.env['JWT_REFRESH_TTL'] = '30d';

async function makeRefreshToken(sub: string, jti: string) {
  return jwt.signAsync({ sub, typ: 'refresh', jti }, { secret: refreshSecret, expiresIn: '30d' });
}

// AuthGuardService + AuditLogService are best-effort: they swallow errors
// when the underlying tables are missing. Stubbing them out is enough.
const guardStub = {
  isLocked: async () => false,
  recordFailure: async () => false,
  clear: async () => {},
} as never;
const auditStub = { record: async () => {} } as never;

describe('AuthService.refresh', () => {
  let db: FakeDb;
  let svc: AuthService;

  beforeEach(() => {
    db = new FakeDb();
    svc = new AuthService(db as never, jwt, guardStub, auditStub);
  });

  it('issues a new pair when the refresh row is fresh', async () => {
    const jti = 'jti-1';
    const token = await makeRefreshToken('user-1', jti);

    // SELECT … FROM refresh_tokens returns one row, not used, not revoked
    db.replies.push([{ user_id: 'user-1', used_at: null, revoked_at: null }]);
    // UPDATE refresh_tokens SET used_at = now() WHERE jti
    db.replies.push([]);
    // INSERT (next pair) — no return needed
    db.replies.push([]);

    const out = await svc.refresh(token);
    expect(out.access).toBeTypeOf('string');
    expect(out.refresh).toBeTypeOf('string');
    expect(db.calls.length).toBeGreaterThanOrEqual(3);
  });

  it('rejects an already-used token AND revokes all user tokens', async () => {
    const token = await makeRefreshToken('user-1', 'jti-replay');

    db.replies.push([{ user_id: 'user-1', used_at: new Date(), revoked_at: null }]);
    db.replies.push([]); // the bulk revoke

    await expect(svc.refresh(token)).rejects.toBeInstanceOf(UnauthorizedException);
    // Last sql call should be the bulk-revoke
    const last = db.calls[db.calls.length - 1]!;
    const sqlText = Array.isArray(last.strings) ? last.strings.join('?') : Array.from(last.strings).join('?');
    expect(sqlText.toLowerCase()).toContain('update refresh_tokens');
  });

  it('rejects a revoked token', async () => {
    const token = await makeRefreshToken('user-1', 'jti-revoked');
    db.replies.push([{ user_id: 'user-1', used_at: null, revoked_at: new Date() }]);
    await expect(svc.refresh(token)).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it('rejects an access token presented as a refresh token', async () => {
    // typ:access is the access-token shape we'd normally issue
    const accessToken = await jwt.signAsync({ sub: 'user-1', typ: 'access', jti: 'x' });
    // The verify step uses JWT_REFRESH_SECRET. So this token isn't valid against
    // the refresh secret and will throw 'invalid refresh' — both paths are acceptable
    // failures for the "wrong type" defence.
    await expect(svc.refresh(accessToken)).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it('rejects a refresh token whose row is missing entirely', async () => {
    const token = await makeRefreshToken('user-ghost', 'jti-orphan');
    db.replies.push([]); // no row
    await expect(svc.refresh(token)).rejects.toBeInstanceOf(UnauthorizedException);
  });
});

describe('AuthService.revokeAll', () => {
  it('marks every active token revoked for a user', async () => {
    const db = new FakeDb();
    const svc = new AuthService(db as never, jwt, guardStub, auditStub);
    db.replies.push([]);
    await svc.revokeAll('user-1');
    expect(db.calls.length).toBe(1);
  });
});

// Sanity: makeRefreshToken returns the expected payload shape
describe('refresh JWT payload', () => {
  it('carries sub + typ + jti', async () => {
    const token = await makeRefreshToken('user-1', 'jti-z');
    const decoded = await jwt.verifyAsync<{ sub: string; typ: string; jti: string }>(token, { secret: refreshSecret });
    expect(decoded).toMatchObject({ sub: 'user-1', typ: 'refresh', jti: 'jti-z' });
  });
});

vi.mock('node:crypto', async () => {
  const real = await vi.importActual<typeof import('node:crypto')>('node:crypto');
  // We rely on real crypto for hashing in AuthService; this just makes vitest happy
  // about explicit imports if any future test patches it.
  return real;
});
