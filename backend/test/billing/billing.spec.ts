import { describe, expect, it, beforeEach } from 'vitest';
import { createHmac } from 'node:crypto';

import { BillingService } from '../../src/billing/billing.service.js';
import { RevenueCatService } from '../../src/billing/revenuecat.service.js';

/**
 * The Stripe webhook signature scheme is a single HMAC over `${ts}.${body}`.
 * We mint a valid header and a tampered one, plus a too-old timestamp, and
 * assert each is accepted/rejected correctly.
 */
function sign(body: string, secret: string, ts = Math.floor(Date.now() / 1000)): string {
  const sig = createHmac('sha256', secret).update(`${ts}.${body}`).digest('hex');
  return `t=${ts},v1=${sig}`;
}

const stubDb = {
  query: () => (() => Promise.resolve([{ id: 'u-1' }])) as any,
} as any;

describe('BillingService.verify', () => {
  const secret = 'whsec_test_123';
  beforeEach(() => {
    process.env['STRIPE_WEBHOOK_SECRET'] = secret;
  });

  it('accepts a valid signature', () => {
    const svc = new BillingService(stubDb);
    const body = JSON.stringify({ type: 'invoice.paid' });
    const event = svc.verify(body, sign(body, secret));
    expect(event.type).toBe('invoice.paid');
  });

  it('rejects a tampered body', () => {
    const svc = new BillingService(stubDb);
    const body = JSON.stringify({ type: 'invoice.paid' });
    const header = sign(body, secret);
    expect(() => svc.verify(body + 'tamper', header)).toThrow();
  });

  it('rejects an expired timestamp', () => {
    const svc = new BillingService(stubDb);
    const body = JSON.stringify({ type: 'invoice.paid' });
    const old = Math.floor(Date.now() / 1000) - 60 * 60;
    expect(() => svc.verify(body, sign(body, secret, old))).toThrow(/too old/);
  });

  it('rejects when the secret is not configured', () => {
    delete process.env['STRIPE_WEBHOOK_SECRET'];
    const svc = new BillingService(stubDb);
    expect(() => svc.verify('{}', 't=1,v1=ff')).toThrow();
  });
});

describe('BillingService.handle', () => {
  beforeEach(() => { process.env['STRIPE_WEBHOOK_SECRET'] = 'whsec_test_123'; });

  /** A tag-template `sql` stub that:
   *   - claims the event_id once and returns it as if newly inserted,
   *   - on the second call for the same id returns [] (ON CONFLICT DO NOTHING),
   *   - returns { id: <userId> } from any UPDATE users statement. */
  function makeDb(processed = new Set<string>(), userId = 'u-42') {
    const observed: { tiers: string[]; calls: string[] } = { tiers: [], calls: [] };
    const db = {
      query: () => (strings: TemplateStringsArray, ...vals: any[]) => {
        const sql = strings.join('?');
        observed.calls.push(sql.trim().split(/\s+/).slice(0, 3).join(' '));
        if (sql.includes('INSERT INTO stripe_processed_events')) {
          const eventId = vals[0] as string;
          if (processed.has(eventId)) return Promise.resolve([]);
          processed.add(eventId);
          return Promise.resolve([{ event_id: eventId }]);
        }
        if (sql.includes('UPDATE stripe_processed_events')) return Promise.resolve([]);
        if (sql.includes('DELETE FROM stripe_processed_events')) {
          const eventId = vals[0] as string;
          processed.delete(eventId);
          return Promise.resolve([]);
        }
        if (sql.includes('UPDATE users')) {
          // The tier is now written as a SQL literal (SET tier = 'premium'|'free')
          // rather than a bound parameter, so detect it from the statement text.
          if (/tier = 'premium'/.test(sql)) observed.tiers.push('premium');
          else if (/tier = 'free'/.test(sql)) observed.tiers.push('free');
          return Promise.resolve([{ id: userId }]);
        }
        return Promise.resolve([]);
      },
    } as any;
    return { db, observed };
  }

  it('promotes user to premium on active subscription', async () => {
    const { db, observed } = makeDb();
    const svc = new BillingService(db);
    const out = await svc.handle({
      id: 'evt_001',
      type: 'customer.subscription.created',
      data: { object: { customer: 'cus_x', status: 'active' } },
    } as any);
    expect(out).toEqual({ userId: 'u-42', duplicate: false });
    expect(observed.tiers).toEqual(['premium']);
  });

  it('links the customer to the user and promotes on checkout.session.completed', async () => {
    // The session carries our own user id in client_reference_id; the handler
    // should resolve the user by id (not by customer) and promote them.
    const updates: { byId: string[]; setStripe: boolean } = { byId: [], setStripe: false };
    const db = {
      query: () => (strings: TemplateStringsArray, ...vals: any[]) => {
        const sql = strings.join('?');
        if (sql.includes('INSERT INTO stripe_processed_events')) return Promise.resolve([{ event_id: vals[0] }]);
        if (sql.includes('UPDATE stripe_processed_events')) return Promise.resolve([]);
        if (sql.includes('UPDATE users') && sql.includes('id::text')) {
          updates.byId.push(vals[vals.length - 1] as string); // userId is the last bound value
          if (sql.includes('stripe_customer_id')) updates.setStripe = true;
          return Promise.resolve([{ id: 'user-77' }]);
        }
        return Promise.resolve([]);
      },
    } as any;
    const svc = new BillingService(db);
    const out = await svc.handle({
      id: 'evt_checkout',
      type: 'checkout.session.completed',
      data: { object: { customer: 'cus_new', client_reference_id: 'user-77' } },
    } as any);
    expect(out).toEqual({ userId: 'user-77', duplicate: false });
    expect(updates.byId).toContain('user-77');
    expect(updates.setStripe).toBe(true);
  });

  it('demotes user to free on subscription deletion', async () => {
    const { db, observed } = makeDb(new Set(), 'u-99');
    const svc = new BillingService(db);
    const out = await svc.handle({
      id: 'evt_002',
      type: 'customer.subscription.deleted',
      data: { object: { customer: 'cus_x', status: 'canceled' } },
    } as any);
    expect(out).toEqual({ userId: 'u-99', duplicate: false });
    expect(observed.tiers).toEqual(['free']);
  });

  it('ignores unrelated event types', async () => {
    const { db } = makeDb();
    const svc = new BillingService(db);
    const out = await svc.handle({ id: 'evt_003', type: 'invoice.finalized' } as any);
    expect(out).toEqual({ userId: null, duplicate: false });
  });

  it('returns duplicate:true on the second delivery of the same event', async () => {
    const processed = new Set<string>();
    const { db, observed } = makeDb(processed);
    const svc = new BillingService(db);
    const evt = {
      id: 'evt_dup',
      type: 'customer.subscription.created',
      data: { object: { customer: 'cus_x', status: 'active' } },
    } as any;
    const first = await svc.handle(evt);
    expect(first).toEqual({ userId: 'u-42', duplicate: false });
    const second = await svc.handle(evt);
    expect(second).toEqual({ userId: null, duplicate: true });
    // The side effect (tier update) ran exactly once.
    expect(observed.tiers).toEqual(['premium']);
  });

  it('rolls back the claim if dispatch throws so Stripe retries can re-deliver', async () => {
    const processed = new Set<string>();
    const db = {
      query: () => (strings: TemplateStringsArray, ...vals: any[]) => {
        const sql = strings.join('?');
        if (sql.includes('INSERT INTO stripe_processed_events')) {
          const eventId = vals[0] as string;
          if (processed.has(eventId)) return Promise.resolve([]);
          processed.add(eventId);
          return Promise.resolve([{ event_id: eventId }]);
        }
        if (sql.includes('DELETE FROM stripe_processed_events')) {
          processed.delete(vals[0] as string);
          return Promise.resolve([]);
        }
        if (sql.includes('UPDATE users')) {
          throw new Error('db down');
        }
        return Promise.resolve([]);
      },
    } as any;
    const svc = new BillingService(db);
    await expect(svc.handle({
      id: 'evt_retry',
      type: 'customer.subscription.created',
      data: { object: { customer: 'cus_x', status: 'active' } },
    } as any)).rejects.toThrow('db down');
    // Claim was rolled back so the next delivery is not treated as a duplicate.
    expect(processed.has('evt_retry')).toBe(false);
  });
});

describe('RevenueCatService.verify', () => {
  const secret = 'rc_secret_abc123';
  const dbStub = { query: () => (() => Promise.resolve([])) as any } as any;

  beforeEach(() => {
    process.env['REVENUECAT_WEBHOOK_SECRET'] = secret;
  });

  it('accepts the correct Bearer header', () => {
    const svc = new RevenueCatService(dbStub);
    expect(() => svc.verify(`Bearer ${secret}`)).not.toThrow();
  });

  it('rejects a missing Authorization header', () => {
    const svc = new RevenueCatService(dbStub);
    expect(() => svc.verify(undefined)).toThrow(/missing auth/);
  });

  it('rejects a wrong secret of the same length', () => {
    const svc = new RevenueCatService(dbStub);
    const sameLengthWrong = 'rc_secret_xyz999';
    expect(sameLengthWrong.length).toBe(secret.length);
    expect(() => svc.verify(`Bearer ${sameLengthWrong}`)).toThrow(/bad auth/);
  });

  it('rejects a shorter wrong secret (length-leak regression)', () => {
    // The previous implementation short-circuited on length mismatch before
    // calling timingSafeEqual, which let an attacker probe the expected
    // length via response-time differences. The hash-first implementation
    // takes the same code path for any input length, so this case should
    // still throw `bad auth` (not `missing auth` or a length-prefix error).
    const svc = new RevenueCatService(dbStub);
    expect(() => svc.verify('Bearer short')).toThrow(/bad auth/);
  });

  it('rejects a longer wrong secret', () => {
    const svc = new RevenueCatService(dbStub);
    expect(() => svc.verify(`Bearer ${secret}-tail`)).toThrow(/bad auth/);
  });

  it('rejects when the webhook secret is not configured', () => {
    delete process.env['REVENUECAT_WEBHOOK_SECRET'];
    // The service captured `secret` in its constructor at the previous
    // beforeEach, so we instantiate AFTER the env delete to mirror what a
    // misconfigured deploy looks like.
    const svc = new RevenueCatService(dbStub);
    expect(() => svc.verify(`Bearer ${secret}`)).toThrow(/not configured/);
  });

  it('rejects a header that lacks the `Bearer ` prefix even if the rest matches', () => {
    const svc = new RevenueCatService(dbStub);
    expect(() => svc.verify(secret)).toThrow(/bad auth/);
  });
});
