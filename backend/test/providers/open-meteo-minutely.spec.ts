import { afterEach, describe, expect, it, vi } from 'vitest';

import { OpenMeteoProvider } from '../../src/providers/open-meteo.provider.js';

/**
 * OpenMeteoProvider minutely_15 → mm/h nowcast normalization.
 *
 * Open-Meteo's `minutely_15.precipitation` is a 15-minute *sum* in mm. The
 * provider converts it to an instantaneous mm/h rate (×4) so 15-min and 1-min
 * providers share one axis, drops everything before the current quarter hour
 * (with 5 min of slack), and caps the window to 9 steps (~2h). We drive these
 * paths by stubbing `global.fetch` with an OM-shaped payload.
 */

const NOW = Date.parse('2026-06-01T12:07:00Z');

/** Minimal current/hourly/daily blocks so normalize() doesn't crash; the tests
 *  only assert on the `minutely` output. */
function baseOm(extra: Record<string, unknown>) {
  return {
    timezone: 'UTC',
    current: {
      time: '2026-06-01T12:00:00Z',
      temperature_2m: 18,
      apparent_temperature: 17,
      relative_humidity_2m: 60,
      pressure_msl: 1015,
      cloud_cover: 30,
      is_day: 1,
      weather_code: 1,
      wind_speed_10m: 10,
      wind_direction_10m: 90,
      wind_gusts_10m: 15,
      precipitation: 0,
      snowfall: 0,
      visibility: 20000,
    },
    hourly: { time: [] },
    daily: { time: [] },
    ...extra,
  };
}

/** Quarter-hour ISO timestamps starting `startOffsetMin` from NOW. */
function quarterHours(count: number, startOffsetMin: number): string[] {
  return Array.from({ length: count }, (_, i) =>
    new Date(NOW + (startOffsetMin + i * 15) * 60_000).toISOString(),
  );
}

function stubFetchWith(payload: unknown) {
  const fn = vi.fn(async () => ({ ok: true, status: 200, json: async () => payload })) as unknown as typeof fetch;
  vi.stubGlobal('fetch', fn);
  return fn;
}

describe('OpenMeteoProvider minutely normalization', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  async function runWithMinutely(block: Record<string, unknown> | undefined) {
    vi.useFakeTimers();
    vi.setSystemTime(NOW);
    stubFetchWith(baseOm(block ? { minutely_15: block } : {}));
    const provider = new OpenMeteoProvider();
    const out = await provider.weather({ lat: 48.2, lon: 11.6 });
    return out.minutely;
  }

  it('converts the 15-min precip sum to an mm/h rate (×4)', async () => {
    const minutely = await runWithMinutely({
      time: quarterHours(4, 0),
      // 0.5mm/15min → 2 mm/h ; 0.25 → 1 ; 1.0 → 4 ; 0 → 0
      precipitation: [0.5, 0.25, 1.0, 0],
      precipitation_probability: [80, 60, 90, 10],
    });
    expect(minutely).toBeDefined();
    expect(minutely!.map((m) => m.precipitationMm)).toEqual([2, 1, 4, 0]);
    expect(minutely!.map((m) => m.precipitationProbability)).toEqual([80, 60, 90, 10]);
  });

  it('rounds the rate to two decimal places', async () => {
    const minutely = await runWithMinutely({
      time: quarterHours(2, 0),
      // 0.123 * 4 = 0.492 → 0.49 ; 0.1 * 4 = 0.4
      precipitation: [0.123, 0.1],
      precipitation_probability: [null, null],
    });
    expect(minutely![0]!.precipitationMm).toBe(0.49);
    expect(minutely![1]!.precipitationMm).toBe(0.4);
  });

  it('floors negative provider noise at 0', async () => {
    const minutely = await runWithMinutely({
      time: quarterHours(2, 0),
      precipitation: [-0.3, 0.5],
      precipitation_probability: [0, 50],
    });
    expect(minutely![0]!.precipitationMm).toBe(0);
    expect(minutely![1]!.precipitationMm).toBe(2);
  });

  it('drops steps that fall before the current quarter hour (past filter)', async () => {
    // Two steps 30 and 15 min in the *past* (beyond the 5-min slack), then
    // three future steps. Only the future ones should survive.
    const past = [
      new Date(NOW - 30 * 60_000).toISOString(),
      new Date(NOW - 15 * 60_000).toISOString(),
    ];
    const future = quarterHours(3, 8); // +8, +23, +38 min
    const minutely = await runWithMinutely({
      time: [...past, ...future],
      precipitation: [9, 9, 0.5, 0.25, 0.5],
      precipitation_probability: [10, 20, 30, 40, 50],
    });
    expect(minutely).toHaveLength(3);
    // The huge past values (9mm) are gone; first surviving rate is 0.5*4 = 2.
    expect(minutely!.map((m) => m.precipitationMm)).toEqual([2, 1, 2]);
  });

  it('keeps the in-progress quarter hour via the 5-minute slack', async () => {
    // A step 3 min in the past is within slack (NOW - 5min cutoff) → retained.
    const minutely = await runWithMinutely({
      time: [new Date(NOW - 3 * 60_000).toISOString(), ...quarterHours(1, 12)],
      precipitation: [0.5, 0.25],
      precipitation_probability: [70, 30],
    });
    expect(minutely).toHaveLength(2);
    expect(minutely![0]!.precipitationMm).toBe(2);
  });

  it('caps the window at 9 steps even when more are supplied', async () => {
    const minutely = await runWithMinutely({
      time: quarterHours(16, 0),
      precipitation: Array.from({ length: 16 }, () => 0.25),
      precipitation_probability: Array.from({ length: 16 }, () => 50),
    });
    expect(minutely).toHaveLength(9);
  });

  it('returns undefined when the minutely block is absent', async () => {
    const minutely = await runWithMinutely(undefined);
    expect(minutely).toBeUndefined();
  });

  it('returns undefined when the minutely time array is empty', async () => {
    const minutely = await runWithMinutely({ time: [], precipitation: [], precipitation_probability: [] });
    expect(minutely).toBeUndefined();
  });

  it('returns undefined when every step is in the past', async () => {
    const minutely = await runWithMinutely({
      time: [
        new Date(NOW - 60 * 60_000).toISOString(),
        new Date(NOW - 45 * 60_000).toISOString(),
      ],
      precipitation: [1, 1],
      precipitation_probability: [50, 50],
    });
    expect(minutely).toBeUndefined();
  });

  it('treats a missing precipitation value as 0 (null-safe)', async () => {
    const minutely = await runWithMinutely({
      time: quarterHours(2, 0),
      precipitation: [null, 0.5],
      precipitation_probability: [null, 80],
    });
    expect(minutely![0]!.precipitationMm).toBe(0);
    expect(minutely![0]!.precipitationProbability).toBeNull();
    expect(minutely![1]!.precipitationMm).toBe(2);
  });

  it('requests minutely_15 + a 14-day horizon in the outbound query', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(NOW);
    const spy = stubFetchWith(baseOm({}));
    const provider = new OpenMeteoProvider();
    await provider.weather({ lat: 48.2, lon: 11.6, days: 14 });

    const url = String((spy as unknown as ReturnType<typeof vi.fn>).mock.calls[0]![0]);
    expect(url).toContain('minutely_15=');
    expect(url).toContain('forecast_minutely_15=12');
    expect(url).toContain('forecast_days=14');
  });
});
