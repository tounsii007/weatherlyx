import { Injectable, BadRequestException } from '@nestjs/common';

import { AuditLogService } from '../common/audit/audit-log.service.js';
import { PgService } from '../db/pg.service.js';

export interface PushSubscribeInput {
  userId: string;
  platform: 'web' | 'ios' | 'android';
  token: string;
  placeId: number;
  types?: string[];
  /** Local quiet-hours window (0–23, from inclusive → to exclusive, wraps past
   *  midnight when from > to). Both omitted = no quiet hours. */
  quietFrom?: number | null;
  quietTo?: number | null;
}

/**
 * Allowed values for `push_subs.types[]`.
 *
 * Two families share the column:
 *   - alert severities — the push-fanout worker matches `a.severity = ANY(types)`;
 *   - sender types — `'daily'` (morning summary), `'rain'` (rain-start) and
 *     `'tempswing'` (big day-over-day high change), consumed by the
 *     daily-summary / rain-start / temp-swing workers.
 *
 * Kept as the single source of truth so the controller DTO and the service-side
 * guard validate against the same list. Additive only — existing subscriptions
 * (which all store severities) stay valid.
 */
export const PUSH_SUB_TYPES = [
  'minor',
  'moderate',
  'severe',
  'extreme',
  'unknown',
  'daily',
  'rain',
  'tempswing',
] as const;
export type PushSubType = (typeof PUSH_SUB_TYPES)[number];

@Injectable()
export class MeService {
  constructor(
    private readonly db: PgService,
    private readonly audit: AuditLogService,
  ) {}

  /**
   * Self-delete the calling account (GDPR Art. 17 — right to erasure).
   *
   * We `DELETE FROM users WHERE id = $1` and rely on the existing
   * `ON DELETE CASCADE` foreign keys (favorites, push_subs, refresh_tokens)
   * to clean up dependent rows in the same transaction. The audit_log row
   * is detached via `ON DELETE SET NULL` so the historical record survives
   * the user record — required by most audit-trail compliance regimes.
   *
   * Stripe subscription is NOT cancelled here. That has to happen in the
   * Stripe customer portal so the user keeps proof of cancellation. We
   * emit `account.delete` to the audit log so support can correlate with
   * Stripe's cancellation events.
   */
  /**
   * Export every row this user owns as a single JSON document
   * (GDPR Art. 20 — right to portability).
   *
   * Includes profile / favorites / push subscriptions / audit log.
   * Excludes refresh-token rows (credentials, not data) and Stripe payloads
   * (those belong to the billing provider's own export).
   */
  async exportAccount(userId: string): Promise<{
    exportedAt: string;
    profile: Record<string, unknown> | null;
    favorites: Array<Record<string, unknown>>;
    pushSubscriptions: Array<Record<string, unknown>>;
    auditLog: Array<Record<string, unknown>>;
  }> {
    const sql = this.db.query();
    const [profileRows, favs, subs, auditRows] = await Promise.all([
      sql`
        SELECT id, email, locale, units, tier, premium_since, created_at, updated_at
          FROM users
         WHERE id = ${userId}
         LIMIT 1
      `,
      sql`
        SELECT place_id, sort, created_at
          FROM favorites
         WHERE user_id = ${userId}
         ORDER BY created_at ASC
      `,
      sql`
        SELECT id, platform, place_id, types, quiet_from, quiet_to, created_at
          FROM push_subs
         WHERE user_id = ${userId}
         ORDER BY created_at ASC
      `,
      // 1000-row cap on the audit slice to keep export bodies bounded;
      // users who need more can request a full dump from support.
      // Wrapped in a try so a missing audit_log table doesn't fail export.
      sql`
        SELECT at, action, meta, ip::text AS ip
          FROM audit_log
         WHERE user_id = ${userId}
         ORDER BY at DESC
         LIMIT 1000
      `.then((r) => r as Array<Record<string, unknown>>, () => [] as Array<Record<string, unknown>>),
    ]);
    await this.audit.record({ action: 'account.export', userId });
    return {
      exportedAt: new Date().toISOString(),
      profile: (profileRows[0] as Record<string, unknown> | undefined) ?? null,
      favorites: favs as Array<Record<string, unknown>>,
      pushSubscriptions: subs as Array<Record<string, unknown>>,
      auditLog: auditRows as Array<Record<string, unknown>>,
    };
  }

  async deleteAccount(userId: string, ip: string | undefined): Promise<{ ok: true }> {
    const sql = this.db.query();
    await this.audit.record({
      action: 'account.delete',
      userId,
      ip: ip ?? null,
    });
    await sql`DELETE FROM users WHERE id = ${userId}`;
    return { ok: true };
  }

  async profile(userId: string) {
    const sql = this.db.query();
    const rows = await sql`
      SELECT id, email, locale, units, tier, premium_since, created_at
        FROM users
       WHERE id = ${userId}
       LIMIT 1
    `;
    return rows[0] ?? null;
  }

  async subscribePush(input: PushSubscribeInput) {
    if (!input.token) throw new BadRequestException('token required');
    if (!['web', 'ios', 'android'].includes(input.platform)) {
      throw new BadRequestException('bad platform');
    }
    const types = input.types?.length ? input.types : ['severe', 'extreme'];
    // Service-side guard mirrors the DTO so non-HTTP callers can't persist a
    // type no worker will ever match. Existing severities + the new
    // 'daily'/'rain' sender types are all allowed.
    const allowed = new Set<string>(PUSH_SUB_TYPES);
    const bad = types.filter((t) => !allowed.has(t));
    if (bad.length > 0) {
      throw new BadRequestException(`invalid push types: ${bad.join(', ')}`);
    }
    // Quiet hours: accept only a complete, in-range window or none at all. A
    // half-set window (one bound) is meaningless to the senders, so reject it.
    const quietFrom = normalizeQuietHour(input.quietFrom);
    const quietTo = normalizeQuietHour(input.quietTo);
    if ((quietFrom === null) !== (quietTo === null)) {
      throw new BadRequestException('quiet hours require both quietFrom and quietTo');
    }
    const sql = this.db.query();
    const rows = await sql`
      INSERT INTO push_subs (user_id, platform, token, place_id, types, quiet_from, quiet_to)
      VALUES (${input.userId}, ${input.platform}, ${input.token}, ${input.placeId}, ${types}, ${quietFrom}, ${quietTo})
      RETURNING id
    `;
    return { id: rows[0]?.['id'] as string };
  }

  async unsubscribePush(userId: string, subId: string) {
    const sql = this.db.query();
    const rows = await sql`
      DELETE FROM push_subs
       WHERE id::text = ${subId}
         AND user_id = ${userId}
       RETURNING id
    `;
    return { removed: rows.length };
  }

  async listFavorites(userId: string) {
    const sql = this.db.query();
    return sql`
      SELECT p.id, p.name, p.country_code, p.admin1, f.sort
        FROM favorites f
        JOIN places p ON p.id = f.place_id
       WHERE f.user_id = ${userId}
       ORDER BY f.sort ASC, f.created_at ASC
    `;
  }

  async addFavorite(userId: string, placeId: number) {
    const sql = this.db.query();
    await sql`
      INSERT INTO favorites (user_id, place_id)
      VALUES (${userId}, ${placeId})
      ON CONFLICT DO NOTHING
    `;
    return { ok: true };
  }

  async removeFavorite(userId: string, placeId: number) {
    const sql = this.db.query();
    await sql`
      DELETE FROM favorites WHERE user_id = ${userId} AND place_id = ${placeId}
    `;
    return { ok: true };
  }
}

/**
 * Coerce an incoming quiet-hour bound to a clean `0–23` integer or `null`.
 * Anything missing / out of range / non-integer collapses to `null` so a
 * malformed value disables the window rather than persisting nonsense.
 */
function normalizeQuietHour(h: number | null | undefined): number | null {
  if (h == null) return null;
  if (!Number.isInteger(h) || h < 0 || h > 23) return null;
  return h;
}
