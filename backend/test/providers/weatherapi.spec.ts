import { describe, expect, it, beforeEach, afterEach, vi } from 'vitest';

import { WeatherApiProvider } from '../../src/providers/weatherapi.provider.js';

/**
 * The WeatherAPI adapter parses upstream JSON into our canonical schema.
 * We don't hit the live API; we feed a minimal known response into `fetch`
 * and assert the normalized shape.
 */
const fixture = {
  current: {
    last_updated_epoch: Math.floor(Date.UTC(2026, 4, 10, 16, 30) / 1000),
    temp_c: 24.3, feelslike_c: 23.7, humidity: 56, pressure_mb: 1014,
    vis_km: 25, uv: 6, cloud: 8,
    wind_kph: 11.2, gust_kph: 18, wind_degree: 25,
    precip_mm: 0, is_day: 1,
    condition: { code: 1000 },
  },
  forecast: {
    forecastday: [
      {
        date: '2026-05-10',
        day: {
          mintemp_c: 18, maxtemp_c: 26, totalprecip_mm: 0,
          daily_chance_of_rain: 10, maxwind_kph: 22, uv: 7,
          condition: { code: 1003 },
        },
        astro: { sunrise: '06:38 AM', sunset: '07:22 PM', moon_phase: 'Full Moon' },
        hour: [
          {
            time_epoch: Math.floor(Date.UTC(2026, 4, 10, 17, 0) / 1000),
            time: '2026-05-10 17:00',
            temp_c: 23, feelslike_c: 22, precip_mm: 0,
            chance_of_rain: 5,
            wind_kph: 12, gust_kph: 16, cloud: 10, humidity: 55,
            uv: 5, is_day: 1, condition: { code: 1063 },
          },
        ],
      },
    ],
  },
};

describe('WeatherApiProvider', () => {
  beforeEach(() => {
    process.env['WEATHERAPI_KEY'] = 'test-key';
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify(fixture), { status: 200 })));
  });

  afterEach(() => { vi.unstubAllGlobals(); });

  it('reports health.ok when key is present', async () => {
    const p = new WeatherApiProvider();
    const h = await p.health();
    expect(h.ok).toBe(true);
  });

  it('refuses to call without a key', async () => {
    delete process.env['WEATHERAPI_KEY'];
    const p = new WeatherApiProvider();
    await expect(p.weather({ lat: 0, lon: 0 })).rejects.toThrow(/missing api key/);
  });

  it('maps condition code 1000 to clear-day', async () => {
    const p = new WeatherApiProvider();
    const w = await p.weather({ lat: 36.8, lon: 10.18 });
    expect(w.current.condition).toBe('clear-day');
    expect(w.current.temperature).toBe(24.3);
    expect(w.current.windDirection?.cardinal).toBe('NNE');
  });

  it('parses sunrise/sunset into ISO strings', async () => {
    const p = new WeatherApiProvider();
    const w = await p.weather({ lat: 0, lon: 0 });
    expect(w.daily[0]?.sunrise).toBe('2026-05-10T06:38:00Z');
    expect(w.daily[0]?.sunset).toBe('2026-05-10T19:22:00Z');
    expect(w.daily[0]?.moonPhase).toBe(0.5);
  });

  it('preserves precipitation probability through hourly mapping', async () => {
    const p = new WeatherApiProvider();
    const w = await p.weather({ lat: 0, lon: 0 });
    expect(w.hourly[0]?.precipitationProbability).toBe(5);
    expect(w.hourly[0]?.condition).toBe('drizzle');
  });
});
