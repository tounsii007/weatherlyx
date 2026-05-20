import { createHash, timingSafeEqual } from 'node:crypto';

import { Injectable, Logger, UnauthorizedException } from '@nestjs/common';

import { PgService } from '../db/pg.service.js';

/**
 * RevenueCat webhook handler.
 *
 * RevenueCat fans out App-Store and Play-Store subscription events to a
 * single webhook contract, which is what we want for the mobile premium
 * flow. They authenticate the webhook with a static `Authorization:
 * Bearer <secret>` header (their docs call it the "Authorization Header
 * Value" in the dashboard). We verify with a constant-time compare and
 * dedupe on the event id the same way we do for Stripe.
 */
@Injectable()
export class RevenueCatService {
  private readonly log = new Logger(RevenueCatService.name);
  private readonly secret = process.env['REVENUECAT_WEBHOOK_SECRET'] ?? '';

  constructor(private readonly db: PgService) {}

  verify(authHeader: string | undefined): void {
    if (!this.secret) throw new UnauthorizedException('revenuecat not configured');
    if (!authHeader) throw new UnauthorizedException('missing auth');
    const expected = `Bearer ${this.secret}`;

    // Constant-time compare with the length-leak removed.
    //
    // The previous version short-circuited on `a.length !== b.length` before
    // calling timingSafeEqual. That branch leaks the secret's length to an
    // attacker via timing: by sending varying-length Authorization headers
    // and measuring response latency they can binary-search the byte length
    // of `expected` (= `"Bearer ".length + secret.length`).
    //
    // Hashing both sides to a fixed-size SHA-256 digest first eliminates the
    // length leak — both buffers are always 32 bytes regardless of input,
    // and timingSafeEqual on 32 bytes is constant-time. The header still has
    // to match exactly because SHA-256 is collision-resistant.
    const a = createHash('sha256').update(authHeader).digest();
    const b = createHash('sha256').update(expected).digest();
    if (!timingSafeEqual(a, b)) {
      throw new UnauthorizedException('bad auth');
    }
  }

  /**
   * Map a RevenueCat event to our tier model.
   *
   * The event types we care about:
   *   INITIAL_PURCHASE / RENEWAL / UNCANCELLATION → premium
   *   EXPIRATION / CANCELLATION                   → keep premium until
   *                                                  the expires_date,
   *                                                  but we don't act
   *                                                  here — RevenueCat
   *                                                  emits EXPIRATION
   *                                                  when the grace
   *                                                  period ends and the
   *                                                  user actually loses
   *                                                  access.
   */
  async handle(payload: RevenueCatPayload): Promise<{ userId: string | null; duplicate: boolean }> {
    const eventId = payload.event?.id;
    if (!eventId) {
      this.log.warn('revenuecat event missing id — refusing');
      return { userId: null, duplicate: false };
    }

    const sql = this.db.query();
    // Re-use the Stripe dedupe table; rename in a later migration if the
    // two providers' id namespaces start colliding (they shouldn't —
    // Stripe uses `evt_…`, RevenueCat uses uuid v4).
    let claimed = false;
    try {
      const rows = await sql`
        INSERT INTO stripe_processed_events (event_id, event_type)
        VALUES (${eventId}, ${`revenuecat.${payload.event?.type ?? 'unknown'}`})
        ON CONFLICT (event_id) DO NOTHING
        RETURNING event_id
      `;
      claimed = rows.length > 0;
    } catch (e) {
      this.log.debug(`processed_events insert failed: ${(e as Error).message}`);
    }
    if (!claimed) {
      this.log.log(`revenuecat event ${eventId} already processed — skipping`);
      return { userId: null, duplicate: true };
    }

    const type = payload.event?.type ?? '';
    const appUserId = payload.event?.app_user_id;
    if (!appUserId) return { userId: null, duplicate: false };

    const grants = new Set(['INITIAL_PURCHASE', 'RENEWAL', 'UNCANCELLATION', 'PRODUCT_CHANGE']);
    const revokes = new Set(['EXPIRATION', 'BILLING_ISSUE']);
    let tier: 'premium' | 'free' | null = null;
    if (grants.has(type)) tier = 'premium';
    if (revokes.has(type)) tier = 'free';
    if (!tier) return { userId: null, duplicate: false };

    // RevenueCat's `app_user_id` is what the mobile client passes to its
    // SDK — by convention we pass the user's UUID from our auth system.
    const rows = await sql`
      UPDATE users
         SET tier = ${tier}, updated_at = now()
       WHERE id::text = ${appUserId}
       RETURNING id
    `;
    const userId = (rows[0]?.['id'] as string | undefined) ?? null;
    if (userId) this.log.log(`revenuecat→user ${userId} now ${tier} (${type})`);
    return { userId, duplicate: false };
  }
}

interface RevenueCatPayload {
  event?: {
    id?: string;
    type?: string;
    app_user_id?: string;
    product_id?: string;
    expiration_at_ms?: number;
  };
}
