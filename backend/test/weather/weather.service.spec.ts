import type { AirQuality, MinutelyPoint, WeatherAlert, WeatherResponse } from '@weatherlyx/shared';
import { afterEach, describe, expect, it, vi } from 'vitest';

import type { NormalizedWeather } from '../../src/providers/provider.interface.js';
import { WeatherService } from '../../src/weather/weather.service.js';
import type { WeatherQueryDto } from '../../src/weather/dto/weather-query.dto.js';

/**
 * Hermetic tests for WeatherService.getWeather. Every collaborator (provider
 * router, locations, Redis cache, alerts) is a hand-rolled fake so the test
 * touches no network / DB / Redis. We focus on the orchestration contract:
 *   - always fetch the full 14-day horizon (one cache entry serves 7 *and* 14)
 *   - surface minutely / airQuality / alerts onto the response
 *   - cache hit short-circuits the provider chain
 *   - ensemble flag routes to fetchEnsemble
 *   - bonus calls (AQ + alerts) failing must not sink the weather
 *   - concurrent cold-cache requests dedup onto one in-flight promise
 */

const PLACE = {
  id: 7,
  name: 'Munich',
  country: 'Germany',
  countryCode: 'DE',
  admin1: 'Bavaria',
  timezone: 'Europe/Berlin',
  lat: 48.137,
  lon: 11.575,
} as const;

function normalized(minutely?: MinutelyPoint[] | undefined): NormalizedWeather {
  const now = '2026-06-01T12:00:00.000Z';
  return {
    current: {
      observedAt: now,
      temperature: 21,
      feelsLike: 20,
      humidity: 55,
      pressure: 1013,
      dewPoint: 11,
      visibilityKm: 18,
      uvIndex: 4,
      cloudCover: 25,
      windSpeed: 12,
      windGust: 20,
      windDirection: { degrees: 90, cardinal: 'E' },
      precipitationMm: 0,
      snowMm: 0,
      condition: 'clear-day',
      icon: 'sun',
      isDay: true,
    },
    hourly: [],
    daily: [],
    ...(minutely !== undefined ? { minutely } : {}),
  } as NormalizedWeather;
}

const SAMPLE_MINUTELY: MinutelyPoint[] = [
  { time: '2026-06-01T12:00:00.000Z', precipitationMm: 0, precipitationProbability: 10 },
  { time: '2026-06-01T12:15:00.000Z', precipitationMm: 2, precipitationProbability: 80 },
];

const SAMPLE_AQ: AirQuality = {
  observedAt: '2026-06-01T12:00:00.000Z',
  aqi: 18,
  aqiScale: 'eu-eaqi',
  category: 'good',
  pm25: 5,
  pm10: 9,
  o3: 40,
  no2: 12,
  so2: 2,
  co: 100,
  pollen: null,
  hourly: null,
};

const SAMPLE_ALERT = {
  id: 'a1',
  event: 'Wind',
  severity: 'moderate',
  headline: 'Windy',
} as unknown as WeatherAlert;

/** Build the four fakes the service constructor wants. */
function makeDeps(opts: {
  cacheHit?: WeatherResponse | null;
  weather?: () => Promise<{ data: NormalizedWeather; chain: string[]; source: string }>;
  ensemble?: () => Promise<{ data: NormalizedWeather; chain: string[]; source: string }>;
  airQuality?: () => Promise<AirQuality | null>;
  alerts?: () => Promise<WeatherAlert[]>;
}) {
  const store = new Map<string, unknown>();
  const cache = {
    // A non-null `cacheHit` simulates a warm cache; otherwise fall through to
    // the (empty) store so the provider chain runs.
    get: vi.fn(async (k: string) => (opts.cacheHit ? (opts.cacheHit as never) : ((store.get(k) ?? null) as never))),
    set: vi.fn(async (k: string, v: unknown) => {
      store.set(k, v);
    }),
  };
  const router = {
    fetchWeather: vi.fn(opts.weather ?? (async () => ({ data: normalized(SAMPLE_MINUTELY), chain: ['open-meteo'], source: 'open-meteo' }))),
    fetchEnsemble: vi.fn(opts.ensemble ?? (async () => ({ data: normalized(SAMPLE_MINUTELY), chain: ['a', 'b'], source: 'ensemble(a+b)' }))),
    fetchAirQuality: vi.fn(opts.airQuality ?? (async () => SAMPLE_AQ)),
  };
  const locations = {
    byId: vi.fn(async () => PLACE),
    nearestOrSynthetic: vi.fn(async () => PLACE),
    trackView: vi.fn(async () => undefined),
  };
  const alerts = {
    forPoint: vi.fn(opts.alerts ?? (async () => [SAMPLE_ALERT])),
  };
  return { cache, router, locations, alerts };
}

function build(deps: ReturnType<typeof makeDeps>): WeatherService {
  return new WeatherService(
    deps.router as never,
    deps.locations as never,
    deps.cache as never,
    deps.alerts as never,
  );
}

const baseQuery: WeatherQueryDto = { lat: 48.137, lon: 11.575 } as WeatherQueryDto;

describe('WeatherService.getWeather', () => {
  afterEach(() => vi.restoreAllMocks());

  it('fetches the full 14-day horizon (not 7) for one cache entry', async () => {
    const deps = makeDeps({ cacheHit: null });
    const svc = build(deps);

    await svc.getWeather(baseQuery);

    expect(deps.router.fetchWeather).toHaveBeenCalledTimes(1);
    const q = deps.router.fetchWeather.mock.calls[0]![0];
    expect(q.days).toBe(14);
    expect(q.hours).toBe(48);
    expect(q.lat).toBe(PLACE.lat);
    expect(q.lon).toBe(PLACE.lon);
    expect(q.countryCode).toBe('DE');
  });

  it('surfaces minutely, airQuality and alerts onto the response', async () => {
    const deps = makeDeps({ cacheHit: null });
    const svc = build(deps);

    const out = await svc.getWeather(baseQuery);

    expect(out.minutely).toEqual(SAMPLE_MINUTELY);
    expect(out.airQuality).toEqual(SAMPLE_AQ);
    expect(out.alerts).toEqual([SAMPLE_ALERT]);
    expect(out.meta.source).toBe('open-meteo');
    expect(out.meta.fallbackChain).toEqual(['open-meteo']);
  });

  it('coerces an absent minutely series to null (never undefined)', async () => {
    const deps = makeDeps({
      cacheHit: null,
      weather: async () => ({ data: normalized(undefined), chain: ['open-meteo'], source: 'open-meteo' }),
    });
    const svc = build(deps);

    const out = await svc.getWeather(baseQuery);
    expect(out.minutely).toBeNull();
  });

  it('returns the cached response without calling the provider chain', async () => {
    const cached: WeatherResponse = {
      units: { temperature: 'c', wind: 'kmh', precipitation: 'mm', pressure: 'hpa', distance: 'km' },
      locale: 'en',
      place: { ...PLACE },
      current: normalized().current,
      hourly: [],
      daily: [],
      minutely: null,
      airQuality: null,
      alerts: [],
      meta: { source: 'open-meteo', ageSeconds: 999, stale: false, fallbackChain: [] },
    } as WeatherResponse;
    const deps = makeDeps({ cacheHit: cached });
    const svc = build(deps);

    const out = await svc.getWeather(baseQuery);

    expect(deps.router.fetchWeather).not.toHaveBeenCalled();
    // ageSeconds is recomputed from observedAt on a cache hit.
    expect(out.meta.ageSeconds).toBeGreaterThanOrEqual(0);
    expect(out.meta.source).toBe('open-meteo');
  });

  it('routes to fetchEnsemble when ensemble=true', async () => {
    const deps = makeDeps({ cacheHit: null });
    const svc = build(deps);

    const out = await svc.getWeather({ ...baseQuery, ensemble: true } as WeatherQueryDto);

    expect(deps.router.fetchEnsemble).toHaveBeenCalledTimes(1);
    expect(deps.router.fetchWeather).not.toHaveBeenCalled();
    expect(out.meta.source).toBe('ensemble(a+b)');
  });

  it('still ships weather when air quality fails (swallows to null)', async () => {
    const deps = makeDeps({
      cacheHit: null,
      airQuality: async () => {
        throw new Error('AQ upstream 500');
      },
    });
    const svc = build(deps);

    const out = await svc.getWeather(baseQuery);
    expect(out.airQuality).toBeNull();
    expect(out.current.temperature).toBe(21);
  });

  it('still ships weather when alerts lookup fails (swallows to [])', async () => {
    const deps = makeDeps({
      cacheHit: null,
      alerts: async () => {
        throw new Error('pg down');
      },
    });
    const svc = build(deps);

    const out = await svc.getWeather(baseQuery);
    expect(out.alerts).toEqual([]);
  });

  it('resolves a placeId via locations.byId rather than nearest', async () => {
    const deps = makeDeps({ cacheHit: null });
    const svc = build(deps);

    await svc.getWeather({ placeId: 7 } as WeatherQueryDto);

    expect(deps.locations.byId).toHaveBeenCalledWith(7);
    expect(deps.locations.nearestOrSynthetic).not.toHaveBeenCalled();
  });

  it('writes the assembled response into the cache', async () => {
    const deps = makeDeps({ cacheHit: null });
    const svc = build(deps);

    await svc.getWeather(baseQuery);

    expect(deps.cache.set).toHaveBeenCalledTimes(1);
    const [, value] = deps.cache.set.mock.calls[0]!;
    expect((value as WeatherResponse).meta.source).toBe('open-meteo');
  });

  it('dedups concurrent cold-cache requests onto a single provider call', async () => {
    let resolve!: (v: { data: NormalizedWeather; chain: string[]; source: string }) => void;
    const gate = new Promise<{ data: NormalizedWeather; chain: string[]; source: string }>((r) => {
      resolve = r;
    });
    const deps = makeDeps({ cacheHit: null, weather: () => gate });
    const svc = build(deps);

    const p1 = svc.getWeather(baseQuery);
    const p2 = svc.getWeather(baseQuery);
    resolve({ data: normalized(SAMPLE_MINUTELY), chain: ['open-meteo'], source: 'open-meteo' });
    const [r1, r2] = await Promise.all([p1, p2]);

    expect(deps.router.fetchWeather).toHaveBeenCalledTimes(1);
    expect(r1.meta.source).toBe('open-meteo');
    expect(r2.meta.source).toBe('open-meteo');
  });
});
