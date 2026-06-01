import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { CheckoutService } from '../../src/billing/checkout.service.js';

/** Stub PgService returning the given user row from the lookup SELECT. */
function dbWithUser(row: Record<string, unknown> | null) {
  return {
    query: () => (strings: TemplateStringsArray) => {
      const sql = strings.join('?');
      if (/SELECT email, stripe_customer_id/i.test(sql)) {
        return Promise.resolve(row ? [row] : []);
      }
      return Promise.resolve([]);
    },
  } as never;
}

/** Capture the status thrown by an HttpException-style error. */
async function statusOf(p: Promise<unknown>): Promise<number> {
  try {
    await p;
  } catch (e) {
    return (e as { getStatus?: () => number }).getStatus?.() ?? 0;
  }
  throw new Error('expected the call to throw');
}

const ENV_KEYS = ['STRIPE_SECRET_KEY', 'STRIPE_PRICE_PREMIUM', 'APP_URL'] as const;

describe('CheckoutService', () => {
  const saved: Record<string, string | undefined> = {};
  beforeEach(() => {
    for (const k of ENV_KEYS) { saved[k] = process.env[k]; delete process.env[k]; }
  });
  afterEach(() => {
    for (const k of ENV_KEYS) {
      if (saved[k] === undefined) delete process.env[k];
      else process.env[k] = saved[k];
    }
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  describe('isConfigured()', () => {
    it('is false when the secret key is missing', () => {
      process.env['STRIPE_PRICE_PREMIUM'] = 'price_123';
      expect(new CheckoutService(dbWithUser(null)).isConfigured()).toBe(false);
    });
    it('is false when the price id is missing', () => {
      process.env['STRIPE_SECRET_KEY'] = 'sk_test_x';
      expect(new CheckoutService(dbWithUser(null)).isConfigured()).toBe(false);
    });
    it('is true when both are present', () => {
      process.env['STRIPE_SECRET_KEY'] = 'sk_test_x';
      process.env['STRIPE_PRICE_PREMIUM'] = 'price_123';
      expect(new CheckoutService(dbWithUser(null)).isConfigured()).toBe(true);
    });
  });

  describe('createSession() when unconfigured', () => {
    it('throws 503 (no fetch attempted) when Stripe key is absent', async () => {
      const fetchSpy = vi.fn();
      vi.stubGlobal('fetch', fetchSpy);
      const svc = new CheckoutService(dbWithUser(null));
      expect(await statusOf(svc.createSession('u-1'))).toBe(503);
      expect(fetchSpy).not.toHaveBeenCalled();
    });
  });

  describe('createSession() when configured', () => {
    beforeEach(() => {
      process.env['STRIPE_SECRET_KEY'] = 'sk_test_x';
      process.env['STRIPE_PRICE_PREMIUM'] = 'price_premium';
      process.env['APP_URL'] = 'https://app.example.com';
    });

    it('returns the hosted url and posts a well-formed session', async () => {
      const fetchSpy = vi.fn(async () =>
        new Response(JSON.stringify({ url: 'https://checkout.stripe.com/c/sess_abc' }), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        }),
      );
      vi.stubGlobal('fetch', fetchSpy);

      const svc = new CheckoutService(dbWithUser({ email: 'a@b.c', stripe_customer_id: null }));
      const out = await svc.createSession('user-42');
      expect(out).toEqual({ url: 'https://checkout.stripe.com/c/sess_abc' });

      expect(fetchSpy).toHaveBeenCalledTimes(1);
      const [url, init] = fetchSpy.mock.calls[0] as [string, RequestInit];
      expect(url).toBe('https://api.stripe.com/v1/checkout/sessions');
      const headers = init.headers as Record<string, string>;
      expect(headers['authorization']).toBe('Bearer sk_test_x');
      const body = String(init.body);
      // Subscription mode, the configured price, our user reference, and the
      // success/cancel URLs derived from APP_URL.
      expect(body).toContain('mode=subscription');
      expect(body).toContain('line_items%5B0%5D%5Bprice%5D=price_premium');
      expect(body).toContain('client_reference_id=user-42');
      expect(body).toContain('success_url=https%3A%2F%2Fapp.example.com%2Fupgrade');
      expect(body).toContain('cancel_url=https%3A%2F%2Fapp.example.com%2Fupgrade');
      // No existing customer → prefill by email instead.
      expect(body).toContain('customer_email=a%40b.c');
    });

    it('reuses an existing stripe_customer_id over customer_email', async () => {
      const fetchSpy = vi.fn(async () =>
        new Response(JSON.stringify({ url: 'https://checkout.stripe.com/c/sess_def' }), { status: 200 }),
      );
      vi.stubGlobal('fetch', fetchSpy);

      const svc = new CheckoutService(dbWithUser({ email: 'a@b.c', stripe_customer_id: 'cus_existing' }));
      await svc.createSession('user-42');
      const body = String((fetchSpy.mock.calls[0] as [string, RequestInit])[1].body);
      expect(body).toContain('customer=cus_existing');
      expect(body).not.toContain('customer_email');
    });

    it('maps a Stripe error response to 502', async () => {
      vi.stubGlobal('fetch', vi.fn(async () => new Response('{"error":{"message":"bad"}}', { status: 400 })));
      const svc = new CheckoutService(dbWithUser({ email: 'a@b.c', stripe_customer_id: null }));
      expect(await statusOf(svc.createSession('user-42'))).toBe(502);
    });

    it('maps a missing url in the Stripe response to 502', async () => {
      vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 200 })));
      const svc = new CheckoutService(dbWithUser({ email: 'a@b.c', stripe_customer_id: null }));
      expect(await statusOf(svc.createSession('user-42'))).toBe(502);
    });

    it('maps a network failure to 502', async () => {
      vi.stubGlobal('fetch', vi.fn(async () => { throw new Error('ECONNREFUSED'); }));
      const svc = new CheckoutService(dbWithUser({ email: 'a@b.c', stripe_customer_id: null }));
      expect(await statusOf(svc.createSession('user-42'))).toBe(502);
    });
  });
});
