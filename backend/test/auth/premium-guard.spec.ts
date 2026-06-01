import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { ExecutionContext } from '@nestjs/common';

import { PremiumGuard } from '../../src/auth/premium.guard.js';

/**
 * Build a minimal ExecutionContext whose HTTP request carries the given `user`
 * (as JwtAuthGuard would have attached it). The guard only ever calls
 * `switchToHttp().getRequest()`, so the rest is stubbed.
 */
function ctxWithUser(user: { tier?: string } | undefined): ExecutionContext {
  const req = { user };
  return {
    switchToHttp: () => ({ getRequest: () => req }),
  } as unknown as ExecutionContext;
}

/** Pull the HTTP status + body out of whatever the guard threw. */
function thrown(fn: () => unknown): { status: number; body: unknown } {
  try {
    fn();
  } catch (e) {
    const err = e as { getStatus?: () => number; getResponse?: () => unknown };
    return { status: err.getStatus?.() ?? 0, body: err.getResponse?.() };
  }
  throw new Error('expected the guard to throw');
}

describe('PremiumGuard', () => {
  const prev = process.env['PREMIUM_ENFORCED'];
  beforeEach(() => { delete process.env['PREMIUM_ENFORCED']; });
  afterEach(() => {
    if (prev === undefined) delete process.env['PREMIUM_ENFORCED'];
    else process.env['PREMIUM_ENFORCED'] = prev;
  });

  describe('flag OFF (default open access)', () => {
    it('allows a premium user', () => {
      expect(new PremiumGuard().canActivate(ctxWithUser({ tier: 'premium' }))).toBe(true);
    });
    it('allows a free user', () => {
      expect(new PremiumGuard().canActivate(ctxWithUser({ tier: 'free' }))).toBe(true);
    });
    it('allows an anonymous caller (no user on the request)', () => {
      expect(new PremiumGuard().canActivate(ctxWithUser(undefined))).toBe(true);
    });
    it('treats an explicit PREMIUM_ENFORCED=false as off', () => {
      process.env['PREMIUM_ENFORCED'] = 'false';
      expect(new PremiumGuard().canActivate(ctxWithUser(undefined))).toBe(true);
    });
  });

  describe('flag ON (enforced)', () => {
    beforeEach(() => { process.env['PREMIUM_ENFORCED'] = 'true'; });

    it('allows a premium user', () => {
      expect(new PremiumGuard().canActivate(ctxWithUser({ tier: 'premium' }))).toBe(true);
    });

    it('rejects a free user with 402 { error: premium_required }', () => {
      const { status, body } = thrown(() => new PremiumGuard().canActivate(ctxWithUser({ tier: 'free' })));
      expect(status).toBe(402);
      expect(body).toEqual({ error: 'premium_required' });
    });

    it('rejects an anonymous caller with 402 { error: premium_required }', () => {
      const { status, body } = thrown(() => new PremiumGuard().canActivate(ctxWithUser(undefined)));
      expect(status).toBe(402);
      expect(body).toEqual({ error: 'premium_required' });
    });

    it('is case-insensitive on the flag value (TRUE enforces)', () => {
      process.env['PREMIUM_ENFORCED'] = 'TRUE';
      expect(PremiumGuard.isEnforced()).toBe(true);
      const { status } = thrown(() => new PremiumGuard().canActivate(ctxWithUser({ tier: 'free' })));
      expect(status).toBe(402);
    });
  });

  describe('isEnforced()', () => {
    it('defaults to false when unset', () => {
      expect(PremiumGuard.isEnforced()).toBe(false);
    });
    it('is false for any non-"true" value', () => {
      process.env['PREMIUM_ENFORCED'] = '1';
      expect(PremiumGuard.isEnforced()).toBe(false);
      process.env['PREMIUM_ENFORCED'] = 'yes';
      expect(PremiumGuard.isEnforced()).toBe(false);
    });
  });
});
