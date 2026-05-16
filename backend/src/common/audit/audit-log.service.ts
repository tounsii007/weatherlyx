import { Injectable, Logger } from '@nestjs/common';

import { PgService } from '../../db/pg.service.js';

/**
 * Append-only audit log for security-sensitive actions.
 *
 * Best-effort by design — if the `audit_log` table doesn't exist (the
 * migration hasn't run, common in unit tests) the call swallows the error
 * and logs at debug level. We never want a missing audit row to block the
 * primary action it was attached to.
 */
@Injectable()
export class AuditLogService {
  private readonly log = new Logger(AuditLogService.name);

  constructor(private readonly db: PgService) {}

  async record(args: {
    action: string;
    userId?: string | null;
    ip?: string | null;
    meta?: Record<string, unknown>;
  }): Promise<void> {
    const sql = this.db.query();
    const meta = redactMeta(args.meta ?? {});
    const metaJson = JSON.stringify(meta);
    try {
      await sql`
        INSERT INTO audit_log (action, user_id, ip, meta)
        VALUES (
          ${args.action},
          ${args.userId ?? null},
          ${args.ip ?? null}::inet,
          ${metaJson}::jsonb
        )
      `;
    } catch (e) {
      this.log.debug(`audit_log insert skipped (${args.action}): ${(e as Error).message}`);
    }
  }
}

/**
 * Strip / mask sensitive fields before they hit JSONB.
 *
 * audit_log.meta is GIN-indexed and queryable by anyone with read access on
 * the table. We never want a raw password, token, or full email in there:
 *
 *   - Drop entirely: password, password_hash, token, refresh_token,
 *     authorization, secret, set-cookie.
 *   - Mask emails to a stable prefix + suffix so an auditor can group
 *     events by account without disclosing the actual address.
 *   - Cap any string value at 256 chars to keep rows bounded.
 */
const DROP_KEYS = new Set([
  'password', 'passwordhash', 'passwordconfirm',
  'token', 'refreshtoken', 'accesstoken',
  'authorization', 'cookie', 'setcookie',
  'secret', 'apikey',
]);
const MAX_STR = 256;

export function redactMeta(input: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [rawKey, rawVal] of Object.entries(input)) {
    const key = rawKey.toLowerCase().replace(/[_-]/g, '');
    if (DROP_KEYS.has(key)) continue;
    if (key === 'email' && typeof rawVal === 'string') {
      out.email = maskEmail(rawVal);
      continue;
    }
    if (typeof rawVal === 'string') {
      out[rawKey] = rawVal.length > MAX_STR ? `${rawVal.slice(0, MAX_STR)}…` : rawVal;
      continue;
    }
    out[rawKey] = rawVal;
  }
  return out;
}

/** "john.smith@example.com" → "j…h@example.com". Domain preserved so
 *  incident grouping still works; first/last char of the local part
 *  let support recognise the user without disclosing the full address. */
export function maskEmail(email: string): string {
  const at = email.indexOf('@');
  if (at < 0) return '[masked]';
  const local = email.slice(0, at);
  const domain = email.slice(at);
  if (local.length <= 2) return `*${domain}`;
  return `${local[0]}…${local[local.length - 1]}${domain}`;
}
