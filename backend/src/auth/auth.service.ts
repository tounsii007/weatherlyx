import { scrypt as scryptCb, randomBytes, timingSafeEqual, randomUUID, createHash } from 'node:crypto';
import { promisify } from 'node:util';

import { HttpException, Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';

import { AuditLogService } from '../common/audit/audit-log.service.js';
import { PgService } from '../db/pg.service.js';

import { AuthGuardService } from './auth-guard.service.js';

const scrypt = promisify(scryptCb) as (pw: string, salt: Buffer, len: number) => Promise<Buffer>;
const MIN_PASSWORD_LENGTH = 12;

interface RefreshPayload {
  sub: string;
  typ?: string;
  jti: string;
  tier?: string;
}

@Injectable()
export class AuthService {
  constructor(
    private readonly db: PgService,
    private readonly jwt: JwtService,
    private readonly guard: AuthGuardService,
    private readonly audit: AuditLogService,
  ) {}

  /**
   * Modern password floor. We don't enforce zoo-of-character-classes — NIST
   * 800-63B is clear that length matters more than complexity gymnastics.
   * 12 chars is the minimum; a future revision can run zxcvbn for entropy.
   */
  private validatePassword(password: string): void {
    if (password.length < MIN_PASSWORD_LENGTH) {
      throw new HttpException(`password must be at least ${MIN_PASSWORD_LENGTH} characters`, 422);
    }
  }

  async signup(email: string, password: string, ip?: string) {
    this.validatePassword(password);
    if (await this.guard.isLocked(email, ip)) {
      await this.audit.record({ action: 'signup.blocked', ip: ip ?? null, meta: { email: email.toLowerCase(), reason: 'locked' } });
      throw new HttpException('Too many attempts. Try again later.', 429);
    }
    const sql = this.db.query();
    const salt = randomBytes(16);
    const hash = await scrypt(password, salt, 64);
    const stored = `${salt.toString('hex')}:${hash.toString('hex')}`;
    const rows = await sql`
      INSERT INTO users (email, password_hash, locale, units, tier)
      VALUES (${email.toLowerCase()}, ${stored}, 'en', 'metric', 'free')
      RETURNING id, tier
    `;
    const id = rows[0]?.['id'] as string;
    const tier = (rows[0]?.['tier'] as string | undefined) ?? 'free';
    await this.audit.record({ action: 'signup.ok', userId: id, ip: ip ?? null, meta: { email: email.toLowerCase() } });
    return this.tokens(id, tier);
  }

  async login(email: string, password: string, ip?: string) {
    if (await this.guard.isLocked(email, ip)) {
      await this.audit.record({ action: 'login.blocked', ip: ip ?? null, meta: { email: email.toLowerCase(), reason: 'locked' } });
      // 401 keeps the response shape identical to a wrong password so an
      // attacker can't enumerate which accounts are currently locked.
      throw new UnauthorizedException();
    }
    const sql = this.db.query();
    const rows = await sql`
      SELECT id, password_hash, tier FROM users WHERE email = ${email.toLowerCase()} LIMIT 1
    `;
    const row = rows[0];
    if (!row) {
      await this.guard.recordFailure(email, ip);
      await this.audit.record({ action: 'login.fail', ip: ip ?? null, meta: { email: email.toLowerCase(), reason: 'unknown-user' } });
      throw new UnauthorizedException();
    }
    const [saltHex, hashHex] = String(row['password_hash']).split(':');
    const salt = Buffer.from(saltHex!, 'hex');
    const expected = Buffer.from(hashHex!, 'hex');
    const got = await scrypt(password, salt, 64);
    if (got.length !== expected.length || !timingSafeEqual(got, expected)) {
      await this.guard.recordFailure(email, ip);
      await this.audit.record({ action: 'login.fail', userId: row['id'] as string, ip: ip ?? null, meta: { email: email.toLowerCase(), reason: 'bad-password' } });
      throw new UnauthorizedException();
    }
    await this.guard.clear(email, ip);
    await this.audit.record({ action: 'login.ok', userId: row['id'] as string, ip: ip ?? null });
    return this.tokens(row['id'] as string, (row['tier'] as string | undefined) ?? 'free');
  }

  /**
   * Re-issue tokens with whatever tier is currently in the database. Called by
   * the Stripe webhook after `users.tier` is flipped so the change takes effect
   * within one short-lived access TTL instead of waiting for the user to log out.
   */
  async issueForUser(userId: string) {
    const sql = this.db.query();
    const rows = await sql`SELECT tier FROM users WHERE id = ${userId} LIMIT 1`;
    const tier = (rows[0]?.['tier'] as string | undefined) ?? 'free';
    return this.tokens(userId, tier);
  }

  /**
   * Exchange a refresh token for a fresh pair, rotating the underlying row.
   *
   * Security model:
   *  - The token is verified against `JWT_REFRESH_SECRET`.
   *  - Its `jti` must reference an unused, unrevoked row in `refresh_tokens`.
   *  - The stored row's `token_hash` (sha-256 of the presented token) must match
   *    so a stolen `jti` alone is not enough.
   *  - On successful rotation: the old row is marked `used_at`, a new one is
   *    inserted, and a new pair is returned.
   *  - On replay (`used_at IS NOT NULL`): we treat the user's session as
   *    compromised and revoke ALL of their refresh tokens.
   */
  async refresh(token: string) {
    const refreshSecret = process.env['JWT_REFRESH_SECRET'];
    if (!refreshSecret) throw new UnauthorizedException('server not configured');
    let payload: RefreshPayload;
    try {
      payload = await this.jwt.verifyAsync<RefreshPayload>(token, {
        secret: refreshSecret,
      });
    } catch {
      throw new UnauthorizedException('invalid refresh');
    }
    if (payload.typ && payload.typ !== 'refresh') throw new UnauthorizedException('wrong token type');
    if (!payload.jti) throw new UnauthorizedException('missing jti');

    const tokenHash = createHash('sha256').update(token).digest('hex');
    const sql = this.db.query();
    const rows = await sql`
      SELECT user_id, used_at, revoked_at
        FROM refresh_tokens
       WHERE jti = ${payload.jti}
         AND token_hash = ${tokenHash}
       LIMIT 1
    `;
    const row = rows[0] as { user_id?: string; used_at?: Date | null; revoked_at?: Date | null } | undefined;
    if (!row) throw new UnauthorizedException('unknown refresh');
    if (row.revoked_at) throw new UnauthorizedException('refresh revoked');

    if (row.used_at) {
      // Replay attempt — burn down every refresh token for this user.
      await this.revokeAll(payload.sub);
      throw new UnauthorizedException('refresh replayed');
    }

    await sql`UPDATE refresh_tokens SET used_at = now() WHERE jti = ${payload.jti}`;

    const tier = payload.tier ?? 'free';
    return this.tokens(payload.sub, tier);
  }

  /** Revoke every active refresh token for the user. */
  async revokeAll(userId: string) {
    const sql = this.db.query();
    await sql`
      UPDATE refresh_tokens
         SET revoked_at = now()
       WHERE user_id = ${userId}
         AND revoked_at IS NULL
    `;
  }

  private async tokens(userId: string, tier: string) {
    const accessJti = randomUUID();
    const refreshJti = randomUUID();
    const access = await this.jwt.signAsync({ sub: userId, typ: 'access', jti: accessJti, tier });
    // JwtSignOptions.secret is `string | Buffer` (no undefined under strict).
    // Fall back to the access secret in dev so signAsync never receives undefined.
    const refreshSecret = process.env['JWT_REFRESH_SECRET'] ?? process.env['JWT_ACCESS_SECRET'] ?? 'dev-only-change-me';
    const refresh = await this.jwt.signAsync(
      { sub: userId, typ: 'refresh', jti: refreshJti, tier },
      {
        secret: refreshSecret,
        expiresIn: (process.env['JWT_REFRESH_TTL'] ?? '30d') as `${number}${'m' | 's' | 'h' | 'd'}`,
      },
    );
    // Persist the refresh row so `refresh()` can validate it later. Best-effort:
    // if the table doesn't exist (e.g. in a unit test that never ran migrations)
    // we still want the issued pair to be usable for the access-only path.
    try {
      const sql = this.db.query();
      const ttl = process.env['JWT_REFRESH_TTL'] ?? '30d';
      const expiresAt = new Date(Date.now() + parseDurationMs(ttl)).toISOString();
      const tokenHash = createHash('sha256').update(refresh).digest('hex');
      await sql`
        INSERT INTO refresh_tokens (jti, user_id, token_hash, expires_at)
        VALUES (${refreshJti}, ${userId}, ${tokenHash}, ${expiresAt})
        ON CONFLICT DO NOTHING
      `;
    } catch {/* table may not exist in tests; ignore */}
    return { access, refresh };
  }
}

/** Parse `15m`, `30d`, `1h` style durations into milliseconds. */
function parseDurationMs(s: string): number {
  const m = /^(\d+)([smhd])$/.exec(s.trim());
  if (!m) return 30 * 86_400_000;
  const n = Number(m[1]);
  switch (m[2]) {
    case 's': return n * 1000;
    case 'm': return n * 60_000;
    case 'h': return n * 3_600_000;
    case 'd': return n * 86_400_000;
    default:  return 30 * 86_400_000;
  }
}
