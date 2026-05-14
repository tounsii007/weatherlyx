import { describe, expect, it, beforeEach, vi } from 'vitest';
import { HttpException } from '@nestjs/common';

import { AiQuotaGuard } from '../../src/ai/ai-quota.guard.js';

/**
 * The guard reads two counters from Redis (per-minute and per-day) and throws
 * if either exceeds the tier's limit. We stub `incrTtl` to return canned values
 * and assert the right exception is raised.
 */
function makeCtx(user?: { sub: string; tier?: string }, ip = '1.2.3.4') {
  const req = { user, ip, headers: {} as Record<string, string> };
  return { switchToHttp: () => ({ getRequest: () => req }) } as any;
}

describe('AiQuotaGuard', () => {
  let perMinReturn = 0;
  let perDayReturn = 0;
  const redis = {
    incrTtl: vi.fn(async (key: string) => {
      if (key.includes(':min:')) { perMinReturn += 1; return perMinReturn; }
      perDayReturn += 1; return perDayReturn;
    }),
  } as any;

  beforeEach(() => {
    perMinReturn = 0; perDayReturn = 0;
    redis.incrTtl.mockClear();
  });

  it('allows the first anon request', async () => {
    const g = new AiQuotaGuard(redis);
    await expect(g.canActivate(makeCtx())).resolves.toBe(true);
  });

  it('throws 429 when the anon per-minute cap is exceeded', async () => {
    const g = new AiQuotaGuard(redis);
    perMinReturn = 5;
    await expect(g.canActivate(makeCtx())).rejects.toBeInstanceOf(HttpException);
  });

  it('lets premium users sail past the free limits', async () => {
    const g = new AiQuotaGuard(redis);
    perMinReturn = 50;  // would fail for free; ok for premium
    perDayReturn = 5_000;
    await expect(g.canActivate(makeCtx({ sub: 'u', tier: 'premium' }))).resolves.toBe(true);
  });

  it('throws 402 when the daily cap is exceeded', async () => {
    const g = new AiQuotaGuard(redis);
    perDayReturn = 1_001;
    let caught: unknown;
    try {
      await g.canActivate(makeCtx({ sub: 'u', tier: 'free' }));
    } catch (e) { caught = e; }
    expect(caught).toBeInstanceOf(HttpException);
    expect((caught as HttpException).getStatus()).toBe(402);
  });
});
