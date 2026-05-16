import { Injectable, Logger } from '@nestjs/common';

import { PgService } from '../db/pg.service.js';

const LOCKOUT_THRESHOLD = Number(process.env['AUTH_LOCKOUT_THRESHOLD'] ?? 8);
const LOCKOUT_WINDOW_MS = Number(process.env['AUTH_LOCKOUT_WINDOW_MS'] ?? 15 * 60_000);
const LOCKOUT_DURATION_MS = Number(process.env['AUTH_LOCKOUT_DURATION_MS'] ?? 30 * 60_000);

/**
 * Tracks login failures along two axes (email + IP) and locks credentials
 * out for a configurable window. Centralised so that signup, login and
 * password-reset all hit the same ledger.
 *
 * Why two axes instead of one?
 *   - Per-email-only blocks targeted spray (someone guessing one user's
 *     password from many IPs) but lets credential-stuffing botnets walk
 *     unimpeded across the user table.
 *   - Per-IP-only blocks the botnet but lets a single attacker on the same
 *     NAT brute-force one account.
 *   Hitting *either* limit triggers the lockout.
 */
@Injectable()
export class AuthGuardService {
  private readonly log = new Logger(AuthGuardService.name);

  constructor(private readonly db: PgService) {}

  /** Returns true if either axis is currently locked. */
  async isLocked(email: string, ip: string | undefined): Promise<boolean> {
    const sql = this.db.query();
    try {
      const rows = await sql<Array<{ axis: string; locked_until: Date | null }>>`
        SELECT axis, locked_until
          FROM auth_failed_attempts
         WHERE (axis = 'email' AND identifier = ${email.toLowerCase()})
            OR (axis = 'ip'    AND identifier = ${ip ?? '0.0.0.0'})
      `;
      const now = Date.now();
      return rows.some((r) => r.locked_until && r.locked_until.getTime() > now);
    } catch (e) {
      // If the migration isn't applied (e.g. unit tests), fail open.
      this.log.debug(`auth_failed_attempts lookup failed: ${(e as Error).message}`);
      return false;
    }
  }

  /** Record a failure. Returns whether either axis just tripped the threshold. */
  async recordFailure(email: string, ip: string | undefined): Promise<boolean> {
    const sql = this.db.query();
    const now = new Date();
    const windowCutoff = new Date(now.getTime() - LOCKOUT_WINDOW_MS);
    const lockUntil = new Date(now.getTime() + LOCKOUT_DURATION_MS);
    try {
      const axes: Array<['email' | 'ip', string]> = [
        ['email', email.toLowerCase()],
        ['ip', ip ?? '0.0.0.0'],
      ];
      let tripped = false;
      for (const [axis, identifier] of axes) {
        const rows = await sql<Array<{ attempts: number }>>`
          INSERT INTO auth_failed_attempts (axis, identifier, attempts, first_at, last_at)
          VALUES (${axis}, ${identifier}, 1, ${now}, ${now})
          ON CONFLICT (axis, identifier) DO UPDATE
            SET attempts = CASE
                  WHEN auth_failed_attempts.last_at < ${windowCutoff} THEN 1
                  ELSE auth_failed_attempts.attempts + 1
                END,
                first_at = CASE
                  WHEN auth_failed_attempts.last_at < ${windowCutoff} THEN ${now}
                  ELSE auth_failed_attempts.first_at
                END,
                last_at = ${now}
          RETURNING attempts
        `;
        const attempts = rows[0]?.attempts ?? 0;
        if (attempts >= LOCKOUT_THRESHOLD) {
          await sql`
            UPDATE auth_failed_attempts
               SET locked_until = ${lockUntil}
             WHERE axis = ${axis} AND identifier = ${identifier}
          `;
          tripped = true;
        }
      }
      return tripped;
    } catch (e) {
      this.log.debug(`recordFailure noop: ${(e as Error).message}`);
      return false;
    }
  }

  /** Clear failure counters on successful login. */
  async clear(email: string, ip: string | undefined): Promise<void> {
    const sql = this.db.query();
    try {
      await sql`
        DELETE FROM auth_failed_attempts
         WHERE (axis = 'email' AND identifier = ${email.toLowerCase()})
            OR (axis = 'ip'    AND identifier = ${ip ?? '0.0.0.0'})
      `;
    } catch (e) {
      this.log.debug(`clear noop: ${(e as Error).message}`);
    }
  }
}
