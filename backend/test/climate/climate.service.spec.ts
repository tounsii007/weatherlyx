import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { ClimateService, type ClimateNormal } from '../../src/climate/climate.service.js';

/**
 * Hermetic unit tests for ClimateService.normalForToday.
 *
 * The service issues a single Open-Meteo archive call (~11 years of daily
 * highs/lows), keeps only the days within ±3 of *today's* calendar day,
 * averages them, and refuses to answer with fewer than 5 samples. We stub
 * `global.fetch` and a minimal Redis so no network / infra is touched.
 *
 * Because the service anchors its window to `new Date()`, the fixtures are
 * generated relative to the actual run date so the test is deterministic on any
 * day of the year (including near the Dec/Jan wrap, exercised separately).
 */

interface FakeRedis {
  get: ReturnType<typeof vi.fn>;
  set: ReturnType<typeof vi.fn>;
}

function fakeRedis(initial?: ClimateNormal | null): FakeRedis {
  return {
    get: vi.fn(async () => initial ?? null),
    set: vi.fn(async () => undefined),
  };
}

/** Build an archive-shaped JSON payload from {date,min,max} rows. */
function archivePayload(rows: { date: string; min: number | null; max: number | null }[]) {
  return {
    daily: {
      time: rows.map((r) => r.date),
      temperature_2m_min: rows.map((r) => r.min),
      temperature_2m_max: rows.map((r) => r.max),
    },
  };
}

/** Return an ISO yyyy-mm-dd string `offsetDays` away from today (UTC). */
function isoFromToday(offsetDays: number, year = new Date().getUTCFullYear() - 1): string {
  const base = new Date(Date.UTC(year, new Date().getUTCMonth(), new Date().getUTCDate()));
  base.setUTCDate(base.getUTCDate() + offsetDays);
  return base.toISOString().slice(0, 10);
}

function mockFetchOnce(payload: unknown, ok = true, status = 200) {
  const fn = vi.fn(async () => ({
    ok,
    status,
    json: async () => payload,
  })) as unknown as typeof fetch;
  vi.stubGlobal('fetch', fn);
  return fn;
}

describe('ClimateService.normalForToday', () => {
  beforeEach(() => {
    vi.unstubAllGlobals();
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('returns the cached value without fetching when present', async () => {
    const cached: ClimateNormal = { normalMin: 9, normalMax: 19, samples: 42, baseline: '2013–2023' };
    const redis = fakeRedis(cached);
    const fetchSpy = mockFetchOnce({});
    const svc = new ClimateService(redis as never);

    const out = await svc.normalForToday(48.2, 11.6);

    expect(out).toEqual(cached);
    expect(fetchSpy).not.toHaveBeenCalled();
    expect(redis.set).not.toHaveBeenCalled();
  });

  it('averages only the days within ±3 of today and ignores far days', async () => {
    // 7 in-window days (offsets -3..+3) at a clean 10/20, plus far-away days at
    // wildly different temps that must NOT pollute the mean.
    const rows = [
      ...[-3, -2, -1, 0, 1, 2, 3].map((d) => ({ date: isoFromToday(d), min: 10, max: 20 })),
      { date: isoFromToday(40), min: -50, max: -40 },
      { date: isoFromToday(-40), min: 90, max: 99 },
      { date: isoFromToday(4), min: 100, max: 100 }, // just outside the window
      { date: isoFromToday(-4), min: 100, max: 100 },
    ];
    const redis = fakeRedis(null);
    mockFetchOnce(archivePayload(rows));
    const svc = new ClimateService(redis as never);

    const out = await svc.normalForToday(48.2, 11.6);

    expect(out).not.toBeNull();
    expect(out!.normalMin).toBe(10);
    expect(out!.normalMax).toBe(20);
    expect(out!.samples).toBe(7); // exactly the 7 in-window days
  });

  it('returns null when fewer than 5 in-window samples are available', async () => {
    // Only 4 in-window days → below the meaningfulness floor.
    const rows = [-1, 0, 1, 2].map((d) => ({ date: isoFromToday(d), min: 5, max: 15 }));
    const redis = fakeRedis(null);
    mockFetchOnce(archivePayload(rows));
    const svc = new ClimateService(redis as never);

    expect(await svc.normalForToday(0, 0)).toBeNull();
    expect(redis.set).not.toHaveBeenCalled(); // nothing worth caching
  });

  it('admits exactly 5 in-window samples (boundary of the rule)', async () => {
    const rows = [-2, -1, 0, 1, 2].map((d) => ({ date: isoFromToday(d), min: 0, max: 10 }));
    const redis = fakeRedis(null);
    mockFetchOnce(archivePayload(rows));
    const svc = new ClimateService(redis as never);

    const out = await svc.normalForToday(0, 0);
    expect(out).not.toBeNull();
    expect(out!.samples).toBe(5);
  });

  it('skips rows with missing/non-numeric temperatures', async () => {
    const rows = [
      { date: isoFromToday(-2), min: 10, max: 20 },
      { date: isoFromToday(-1), min: null, max: 20 }, // dropped
      { date: isoFromToday(0), min: 10, max: null }, // dropped
      { date: isoFromToday(1), min: 12, max: 22 },
      { date: isoFromToday(2), min: 14, max: 24 },
      { date: isoFromToday(3), min: 16, max: 26 },
      { date: isoFromToday(-3), min: 8, max: 18 },
    ];
    const redis = fakeRedis(null);
    mockFetchOnce(archivePayload(rows));
    const svc = new ClimateService(redis as never);

    const out = await svc.normalForToday(0, 0);
    expect(out).not.toBeNull();
    // 5 valid rows: mins 10,12,14,16,8 → 60/5 = 12 ; maxs 20,22,24,26,18 → 110/5 = 22
    expect(out!.samples).toBe(5);
    expect(out!.normalMin).toBe(12);
    expect(out!.normalMax).toBe(22);
  });

  it('rounds the averages to one decimal place', async () => {
    // mins sum 1+2+3+4+5 = 15 / 5 = 3.0 ; maxs 10+11+11+12+12 = 56 / 5 = 11.2
    const rows = [
      { date: isoFromToday(-2), min: 1, max: 10 },
      { date: isoFromToday(-1), min: 2, max: 11 },
      { date: isoFromToday(0), min: 3, max: 11 },
      { date: isoFromToday(1), min: 4, max: 12 },
      { date: isoFromToday(2), min: 5, max: 12 },
    ];
    const redis = fakeRedis(null);
    mockFetchOnce(archivePayload(rows));
    const svc = new ClimateService(redis as never);

    const out = await svc.normalForToday(0, 0);
    expect(out!.normalMin).toBeCloseTo(3.0, 5);
    expect(out!.normalMax).toBeCloseTo(11.2, 5);
  });

  it('caches the computed normal for ~30 days', async () => {
    const rows = [-2, -1, 0, 1, 2].map((d) => ({ date: isoFromToday(d), min: 7, max: 17 }));
    const redis = fakeRedis(null);
    mockFetchOnce(archivePayload(rows));
    const svc = new ClimateService(redis as never);

    await svc.normalForToday(48.2, 11.6);

    expect(redis.set).toHaveBeenCalledTimes(1);
    const [key, value, ttl] = redis.set.mock.calls[0]!;
    expect(typeof key).toBe('string');
    expect(key).toContain('climnorm:');
    expect(ttl).toBe(30 * 86_400);
    expect((value as ClimateNormal).samples).toBe(5);
  });

  it('returns null and does not throw when the archive call is not ok', async () => {
    const redis = fakeRedis(null);
    mockFetchOnce({}, false, 503);
    const svc = new ClimateService(redis as never);

    expect(await svc.normalForToday(0, 0)).toBeNull();
    expect(redis.set).not.toHaveBeenCalled();
  });

  it('returns null when fetch rejects (network error)', async () => {
    const redis = fakeRedis(null);
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        throw new Error('ENOTFOUND');
      }),
    );
    const svc = new ClimateService(redis as never);

    expect(await svc.normalForToday(0, 0)).toBeNull();
  });

  it('returns null when the archive payload has no daily block', async () => {
    const redis = fakeRedis(null);
    mockFetchOnce({});
    const svc = new ClimateService(redis as never);

    expect(await svc.normalForToday(0, 0)).toBeNull();
  });

  it('handles the year-end wrap: late-Dec target pulls in early-Jan days', async () => {
    // Force "today" to Dec 31 so the ±3 window must wrap into Jan 1–3.
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-31T12:00:00Z'));
    try {
      const y = 2024;
      const rows = [
        { date: `${y}-12-29`, min: 1, max: 2 },
        { date: `${y}-12-30`, min: 1, max: 2 },
        { date: `${y}-12-31`, min: 1, max: 2 },
        { date: `${y}-01-01`, min: 1, max: 2 }, // +1 across the boundary
        { date: `${y}-01-02`, min: 1, max: 2 }, // +2
        { date: `${y}-01-03`, min: 1, max: 2 }, // +3
        { date: `${y}-07-01`, min: 99, max: 99 }, // mid-year, far away
      ];
      const redis = fakeRedis(null);
      mockFetchOnce(archivePayload(rows));
      const svc = new ClimateService(redis as never);

      const out = await svc.normalForToday(0, 0);
      expect(out).not.toBeNull();
      expect(out!.samples).toBe(6); // 6 wrapped-window days, July excluded
      expect(out!.normalMax).toBe(2);
    } finally {
      vi.useRealTimers();
    }
  });
});
