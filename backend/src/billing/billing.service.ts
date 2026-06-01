import { createHmac, timingSafeEqual } from 'node:crypto';

import { Injectable, Logger, UnauthorizedException } from '@nestjs/common';

import { PgService } from '../db/pg.service.js';

/**
 * Stripe billing webhook handler.
 *
 * Validates `Stripe-Signature` using the `STRIPE_WEBHOOK_SECRET`, decodes the
 * event, and updates `users.tier` for the matching `stripe_customer_id`. The
 * webhook accepts only events we explicitly care about — unrelated events
 * (invoices.finalized, charges.refunded, …) are ignored so we don't surface
 * 4xx noise in Stripe's retry log.
 *
 * Why not the official Stripe SDK?
 *   The signature scheme is one line of HMAC, and we don't want a 6 MB dep
 *   chain just to verify webhooks. We do still ship the SDK alongside RevenueCat
 *   on the client; this is server-side webhook ingest only.
 */
@Injectable()
export class BillingService {
  private readonly log = new Logger(BillingService.name);
  private readonly secret = process.env['STRIPE_WEBHOOK_SECRET'] ?? '';
  private readonly tolerance = Number(process.env['STRIPE_WEBHOOK_TOLERANCE_SEC'] ?? 300);

  constructor(private readonly db: PgService) {}

  /**
   * Validate the `Stripe-Signature` header. Stripe sends `t=<ts>,v1=<sig>,...`.
   * The signed payload is `${timestamp}.${rawBody}` HMAC-SHA256 with the secret.
   *
   * Returns the decoded event; throws on any tampering or replay (older than
   * `tolerance` seconds).
   */
  verify(rawBody: string, sigHeader: string | undefined): StripeEvent {
    if (!this.secret) throw new UnauthorizedException('billing not configured');
    if (!sigHeader) throw new UnauthorizedException('missing signature');
    const parts = Object.fromEntries(
      sigHeader.split(',').map((p) => {
        const [k, v] = p.split('=');
        return [k ?? '', v ?? ''];
      }),
    );
    const ts = Number(parts['t']);
    const sigs = sigHeader.split(',').filter((p) => p.startsWith('v1=')).map((p) => p.slice(3));
    if (!Number.isFinite(ts) || sigs.length === 0) throw new UnauthorizedException('bad signature header');
    if (Math.abs(Date.now() / 1000 - ts) > this.tolerance) {
      throw new UnauthorizedException('signature too old');
    }
    const expected = createHmac('sha256', this.secret).update(`${ts}.${rawBody}`).digest('hex');
    const expectedBuf = Buffer.from(expected, 'hex');
    const ok = sigs.some((s) => {
      const got = Buffer.from(s, 'hex');
      return got.length === expectedBuf.length && timingSafeEqual(got, expectedBuf);
    });
    if (!ok) throw new UnauthorizedException('signature mismatch');
    return JSON.parse(rawBody) as StripeEvent;
  }

  /**
   * Update `users.tier` based on the Stripe event.
   *
   * Idempotent: each `event.id` is claimed in `stripe_processed_events` on
   * first sight. Duplicate deliveries (Stripe retries on any non-2xx for up
   * to 3 days) return immediately without replaying the side effect.
   */
  async handle(event: StripeEvent): Promise<{ userId: string | null; duplicate: boolean }> {
    if (!event.id) {
      this.log.warn('stripe event missing id — falling back to non-idempotent path');
      return { userId: await this.dispatch(event), duplicate: false };
    }

    const sql = this.db.query();
    let claimed = false;
    try {
      const rows = await sql`
        INSERT INTO stripe_processed_events (event_id, event_type)
        VALUES (${event.id}, ${event.type})
        ON CONFLICT (event_id) DO NOTHING
        RETURNING event_id
      `;
      claimed = rows.length > 0;
    } catch (e) {
      // Migration not applied (e.g. unit test) → process anyway, no dedupe.
      this.log.debug(`stripe_processed_events insert failed: ${(e as Error).message}`);
      return { userId: await this.dispatch(event), duplicate: false };
    }

    if (!claimed) {
      this.log.log(`stripe event ${event.id} already processed — skipping`);
      return { userId: null, duplicate: true };
    }

    try {
      const userId = await this.dispatch(event);
      if (userId) {
        await sql`UPDATE stripe_processed_events SET user_id = ${userId} WHERE event_id = ${event.id}`;
      }
      return { userId, duplicate: false };
    } catch (err) {
      // Roll back the claim so Stripe's next retry can have another go.
      await sql`DELETE FROM stripe_processed_events WHERE event_id = ${event.id}`;
      throw err;
    }
  }

  /** Inner dispatch — pure side effect, no idempotency. */
  private async dispatch(event: StripeEvent): Promise<string | null> {
    switch (event.type) {
      case 'checkout.session.completed': {
        // The session created by our checkout-session endpoint carries
        // `client_reference_id = <our userId>`. On completion Stripe has minted
        // (or reused) a customer; we persist that customer id onto the user so
        // every later subscription.* event resolves by `stripe_customer_id`, and
        // we promote the user to premium right away.
        const obj = event.data?.object as StripeCheckoutSessionLike | undefined;
        if (!obj) return null;
        const userId = obj.client_reference_id ?? obj.metadata?.userId ?? '';
        const customerId = obj.customer ?? '';
        if (userId) {
          return this.linkAndPromote(userId, customerId);
        }
        // No reference id (e.g. a session created outside our flow) — fall back
        // to the customer-id path so legacy/manually-created sessions still work.
        return this.setTierByCustomer(customerId, 'premium');
      }
      case 'customer.subscription.created':
      case 'customer.subscription.updated': {
        const obj = event.data?.object as StripeSubscriptionLike | undefined;
        if (!obj) return null;
        const status = obj.status ?? 'active';
        const tier = status === 'active' || status === 'trialing' ? 'premium' : 'free';
        const customerId = obj.customer ?? '';
        return this.setTierByCustomer(customerId, tier);
      }
      case 'customer.subscription.deleted': {
        const obj = event.data?.object as StripeSubscriptionLike | undefined;
        if (!obj?.customer) return null;
        return this.setTierByCustomer(obj.customer, 'free');
      }
      default:
        this.log.debug(`ignoring stripe event ${event.type}`);
        return null;
    }
  }

  private async setTierByCustomer(customerId: string, tier: 'free' | 'premium'): Promise<string | null> {
    if (!customerId) return null;
    const sql = this.db.query();
    // Also stamp subscription_status + premium_since so the rest of the app has
    // a queryable record beyond the coarse `tier`. `premium_since` is set the
    // first time a user becomes premium (COALESCE keeps the original date across
    // renewals) and cleared on downgrade so a re-subscription starts fresh.
    const rows = tier === 'premium'
      ? await sql`
          UPDATE users
             SET tier = 'premium',
                 subscription_status = 'active',
                 premium_since = COALESCE(premium_since, now()),
                 updated_at = now()
           WHERE stripe_customer_id = ${customerId}
           RETURNING id
        `
      : await sql`
          UPDATE users
             SET tier = 'free',
                 subscription_status = 'canceled',
                 premium_since = NULL,
                 updated_at = now()
           WHERE stripe_customer_id = ${customerId}
           RETURNING id
        `;
    const id = (rows[0]?.['id'] as string | undefined) ?? null;
    if (id) this.log.log(`stripe→user ${id} now ${tier}`);
    return id;
  }

  /**
   * Attach the Stripe customer to the user (so future subscription.* events can
   * resolve them) and promote them to premium. Keyed by our own user id from
   * the checkout session's `client_reference_id`.
   */
  private async linkAndPromote(userId: string, customerId: string): Promise<string | null> {
    const sql = this.db.query();
    const rows = await sql`
      UPDATE users
         SET tier = 'premium',
             subscription_status = 'active',
             premium_since = COALESCE(premium_since, now()),
             stripe_customer_id = COALESCE(${customerId || null}, stripe_customer_id),
             updated_at = now()
       WHERE id::text = ${userId}
       RETURNING id
    `;
    const id = (rows[0]?.['id'] as string | undefined) ?? null;
    if (id) this.log.log(`stripe checkout→user ${id} now premium (customer ${customerId || 'n/a'})`);
    return id;
  }
}

interface StripeSubscriptionLike {
  customer?: string;
  status?: 'active' | 'trialing' | 'canceled' | 'past_due' | 'unpaid' | 'incomplete' | 'incomplete_expired';
}
interface StripeCheckoutSessionLike {
  customer?: string;
  client_reference_id?: string;
  metadata?: { userId?: string };
}
interface StripeEvent {
  id?: string;
  type: string;
  data?: { object?: unknown };
}
