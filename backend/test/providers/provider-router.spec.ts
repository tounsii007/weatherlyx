import { describe, expect, it, vi } from 'vitest';

import { ProviderRouterService } from '../../src/providers/provider-router.service.js';
import {
  WeatherProvider,
  type ProviderCapabilities,
  type CostTier,
  type WeatherQuery,
  type HealthState,
  type NormalizedWeather,
} from '../../src/providers/provider.interface.js';

class FakeProvider extends WeatherProvider {
  readonly capabilities: ProviderCapabilities;
  fetchCalls = 0;

  constructor(
    public readonly name: string,
    public readonly costTier: CostTier,
    public readonly regions: string[] | null,
    private readonly health_: HealthState,
    caps: Partial<ProviderCapabilities> = {},
    private readonly fetchImpl: (q: WeatherQuery) => Promise<NormalizedWeather> = async () => fakeWeather(),
  ) {
    super();
    this.capabilities = {
      current: true, hourly: true, daily: true,
      airQuality: false, pollen: false, alerts: false, radar: false, historical: false,
      ...caps,
    };
  }

  async health() { return this.health_; }
  async weather(q: WeatherQuery) {
    this.fetchCalls++;
    return this.fetchImpl(q);
  }
}

function fakeWeather(): NormalizedWeather {
  const now = new Date().toISOString();
  return {
    current: {
      observedAt: now, temperature: 20, feelsLike: 19, humidity: 60,
      pressure: 1015, dewPoint: 12, visibilityKm: 10, uvIndex: 3,
      cloudCover: 20, windSpeed: 10, windGust: 15,
      windDirection: { degrees: 90, cardinal: 'E' },
      precipitationMm: 0, snowMm: 0, condition: 'clear-day', icon: 'sun', isDay: true,
    },
    hourly: [], daily: [],
  };
}

describe('ProviderRouterService.fetchWeather', () => {
  it('picks the regional provider when one matches the country', async () => {
    const om = new FakeProvider('open-meteo', 'free', null, { ok: true, p95Ms: 200, errorRate: 0.0 });
    const dwd = new FakeProvider('dwd', 'free', ['DE'], { ok: true, p95Ms: 180, errorRate: 0.0 });
    const router = new ProviderRouterService([om, dwd]);

    const r = await router.fetchWeather({ lat: 48.13, lon: 11.57, countryCode: 'DE' });

    expect(r.source).toBe('dwd');
    expect(dwd.fetchCalls).toBe(1);
    expect(om.fetchCalls).toBe(0);
  });

  it('falls back when primary throws', async () => {
    const owm = new FakeProvider('owm', 'low', null, { ok: true, p95Ms: 50, errorRate: 0 }, {},
      async () => { throw new Error('boom'); });
    const om = new FakeProvider('open-meteo', 'free', null, { ok: true, p95Ms: 200, errorRate: 0 });
    const router = new ProviderRouterService([owm, om]);

    const r = await router.fetchWeather({ lat: 0, lon: 0 });

    expect(r.source).toBe('open-meteo');
    expect(r.chain).toEqual(['owm', 'open-meteo']);
  });

  it('rejects providers without required capabilities', async () => {
    const partial = new FakeProvider('partial', 'free', null, { ok: true, p95Ms: 1, errorRate: 0 }, { current: false });
    const full = new FakeProvider('full', 'free', null, { ok: true, p95Ms: 200, errorRate: 0 });
    const router = new ProviderRouterService([partial, full]);

    const r = await router.fetchWeather({ lat: 0, lon: 0 });

    expect(r.source).toBe('full');
    expect(partial.fetchCalls).toBe(0);
  });

  it('caches decision per (region, capability)', async () => {
    const a = new FakeProvider('a', 'free', null, { ok: true, p95Ms: 200, errorRate: 0 });
    const spy = vi.spyOn(a, 'health');
    const router = new ProviderRouterService([a]);

    await router.fetchWeather({ lat: 0, lon: 0, countryCode: 'XX' });
    await router.fetchWeather({ lat: 0, lon: 0, countryCode: 'XX' });

    expect(spy).toHaveBeenCalledTimes(1);
  });

  it('throws when nothing is healthy', async () => {
    const dead = new FakeProvider('dead', 'free', null, { ok: false, p95Ms: 9999, errorRate: 1 });
    const router = new ProviderRouterService([dead]);
    await expect(router.fetchWeather({ lat: 0, lon: 0 })).rejects.toThrow();
  });
});

describe('ProviderRouterService.fetchEnsemble', () => {
  it('blends temperature using weighted mean', async () => {
    const a = new FakeProvider('a', 'free', null, { ok: true, p95Ms: 100, errorRate: 0 }, {},
      async () => ({ ...fakeWeather(), current: { ...fakeWeather().current, temperature: 20 } }));
    const b = new FakeProvider('b', 'free', null, { ok: true, p95Ms: 150, errorRate: 0 }, {},
      async () => ({ ...fakeWeather(), current: { ...fakeWeather().current, temperature: 24 } }));
    const router = new ProviderRouterService([a, b]);

    const r = await router.fetchEnsemble({ lat: 0, lon: 0 }, 2);
    expect(r.source).toContain('ensemble');
    expect(r.data.current.temperature).toBeGreaterThanOrEqual(20);
    expect(r.data.current.temperature).toBeLessThanOrEqual(24);
  });

  it('falls back to single provider when only one succeeds', async () => {
    const ok = new FakeProvider('ok', 'free', null, { ok: true, p95Ms: 100, errorRate: 0 });
    const bad = new FakeProvider('bad', 'free', null, { ok: true, p95Ms: 100, errorRate: 0 }, {},
      async () => { throw new Error('x'); });
    const router = new ProviderRouterService([ok, bad]);

    const r = await router.fetchEnsemble({ lat: 0, lon: 0 });
    expect(r.source).toBe('ok');
  });
});
