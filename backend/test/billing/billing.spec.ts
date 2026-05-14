import { describe, expect, it, beforeEach } from 'vitest';
import { createHmac } from 'node:crypto';

import { BillingService } from '../../src/billing/billing.service.js';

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

  it('promotes user to premium on active subscription', async () => {
    let receivedTier: string | null = null;
    const db = {
      query: () => (strings: TemplateStringsArray, ...vals: any[]) => {
        const sql = strings.join('?');
        if (sql.includes('UPDATE users')) {
          receivedTier = vals[0] as string;
          return Promise.resolve([{ id: 'u-42' }]);
        }
        return Promise.resolve([]);
      },
    } as any;
    const svc = new BillingService(db);
    const out = await svc.handle({
      type: 'customer.subscription.created',
      data: { object: { customer: 'cus_x', status: 'active' } },
    } as any);
    expect(out).toBe('u-42');
    expect(receivedTier).toBe('premium');
  });

  it('demotes user to free on subscription deletion', async () => {
    let receivedTier: string | null = null;
    const db = {
      query: () => (strings: TemplateStringsArray, ...vals: any[]) => {
        const sql = strings.join('?');
        if (sql.includes('UPDATE users')) {
          receivedTier = vals[0] as string;
          return Promise.resolve([{ id: 'u-99' }]);
        }
        return Promise.resolve([]);
      },
    } as any;
    const svc = new BillingService(db);
    const out = await svc.handle({
      type: 'customer.subscription.deleted',
      data: { object: { customer: 'cus_x', status: 'canceled' } },
    } as any);
    expect(out).toBe('u-99');
    expect(receivedTier).toBe('free');
  });

  it('ignores unrelated event types', async () => {
    const svc = new BillingService(stubDb);
    const out = await svc.handle({ type: 'invoice.finalized' } as any);
    expect(out).toBeNull();
  });
});
