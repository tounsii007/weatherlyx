import { HttpException, Injectable, Logger } from '@nestjs/common';

import { PgService } from '../db/pg.service.js';

/**
 * Creates Stripe Checkout Sessions for the premium subscription.
 *
 * Like {@link BillingService}, this deliberately avoids the Stripe SDK and
 * talks to the REST API directly with `fetch` + form-encoding — the one call we
 * need (`POST /v1/checkout/sessions`) is a handful of fields and pulling in the
 * 6 MB SDK just for it isn't worth it. The webhook ingest already follows the
 * same no-SDK approach.
 *
 * Configuration (all from env):
 *   - `STRIPE_SECRET_KEY`     — secret API key. Absent → billing is
 *                               unconfigured and we surface 503 cleanly.
 *   - `STRIPE_PRICE_PREMIUM`  — the recurring Price id for the premium plan.
 *   - `APP_URL`               — public base URL of the web app, used to build
 *                               the success / cancel redirect targets.
 */
@Injectable()
export class CheckoutService {
  private readonly log = new Logger(CheckoutService.name);

  constructor(private readonly db: PgService) {}

  /** True once the minimum Stripe config for checkout is present. */
  isConfigured(): boolean {
    return Boolean(process.env['STRIPE_SECRET_KEY'] && process.env['STRIPE_PRICE_PREMIUM']);
  }

  /**
   * Create a subscription Checkout Session for `userId` and return its hosted
   * URL. Reuses the user's existing `stripe_customer_id` when present so the
   * subscription attaches to the same customer the webhook later resolves.
   *
   * Throws:
   *   - 503 `{ error: 'billing_unconfigured' }` when Stripe keys are missing
   *     (handled by the caller / a clean catch — never crashes the process).
   *   - 502 if Stripe responds with an error (logged, opaque to the client).
   */
  async createSession(userId: string): Promise<{ url: string }> {
    if (!this.isConfigured()) {
      throw new HttpException({ error: 'billing_unconfigured' }, 503);
    }

    const secretKey = process.env['STRIPE_SECRET_KEY'] as string;
    const price = process.env['STRIPE_PRICE_PREMIUM'] as string;
    const appUrl = (process.env['APP_URL'] ?? 'http://localhost:3000').replace(/\/$/, '');

    const { email, customerId } = await this.lookupUser(userId);

    // Stripe's API is application/x-www-form-urlencoded with bracketed nested
    // keys (line_items[0][price]=…). URLSearchParams handles the encoding.
    const form = new URLSearchParams();
    form.set('mode', 'subscription');
    form.set('line_items[0][price]', price);
    form.set('line_items[0][quantity]', '1');
    form.set('success_url', `${appUrl}/upgrade?status=success&session_id={CHECKOUT_SESSION_ID}`);
    form.set('cancel_url', `${appUrl}/upgrade?status=cancelled`);
    // `client_reference_id` echoes back on the webhook event so we can correlate
    // the completed session with our user even before a customer is attached.
    form.set('client_reference_id', userId);
    // Carry the user id into the subscription/customer metadata too — a belt to
    // the client_reference_id braces for the subscription.* webhook events.
    form.set('subscription_data[metadata][userId]', userId);
    if (customerId) {
      form.set('customer', customerId);
    } else if (email) {
      form.set('customer_email', email);
    }

    let res: Response;
    try {
      res = await fetch('https://api.stripe.com/v1/checkout/sessions', {
        method: 'POST',
        headers: {
          authorization: `Bearer ${secretKey}`,
          'content-type': 'application/x-www-form-urlencoded',
        },
        body: form.toString(),
      });
    } catch (e) {
      this.log.error(`stripe checkout request failed: ${(e as Error).message}`);
      throw new HttpException({ error: 'billing_unavailable' }, 502);
    }

    if (!res.ok) {
      const detail = await res.text().catch(() => '');
      this.log.error(`stripe checkout ${res.status}: ${detail.slice(0, 500)}`);
      throw new HttpException({ error: 'billing_unavailable' }, 502);
    }

    const json = (await res.json()) as { url?: string };
    if (!json.url) {
      this.log.error('stripe checkout session had no url');
      throw new HttpException({ error: 'billing_unavailable' }, 502);
    }
    return { url: json.url };
  }

  /** Best-effort lookup of the user's email + existing Stripe customer id. */
  private async lookupUser(userId: string): Promise<{ email: string | null; customerId: string | null }> {
    try {
      const sql = this.db.query();
      const rows = await sql`
        SELECT email, stripe_customer_id FROM users WHERE id = ${userId} LIMIT 1
      `;
      const row = rows[0] as { email?: string; stripe_customer_id?: string } | undefined;
      return {
        email: row?.email ?? null,
        customerId: row?.stripe_customer_id ?? null,
      };
    } catch (e) {
      // Missing table in a unit context, etc. — proceed without prefilling.
      this.log.debug(`user lookup for checkout failed: ${(e as Error).message}`);
      return { email: null, customerId: null };
    }
  }
}
