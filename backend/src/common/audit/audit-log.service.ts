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
    // postgres-js accepts a JSON string and the explicit ::jsonb cast turns
    // it into a JSONB column value. Doing the JSON.stringify ourselves keeps
    // the bind values uniformly typed (string | null) which the driver
    // generics are happiest with.
    const metaJson = JSON.stringify(args.meta ?? {});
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
