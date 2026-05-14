import { describe, expect, it, beforeEach, afterEach, vi } from 'vitest';

import { MeteomaticsProvider } from '../../src/providers/meteomatics.provider.js';

/**
 * Meteomatics returns a parallel-series response: each requested parameter is
 * its own array of {date,value} pairs. We feed two minimal fixtures (hourly +
 * daily) and assert the normalizer aligns the indices correctly.
 */
function hourlyFixture(date: string) {
  return {
    data: [
      { parameter: 't_2m:C',                 coordinates: [{ lat: 0, lon: 0, dates: [{ date, value: 21.5 }] }] },
      { parameter: 't_apparent:C',           coordinates: [{ lat: 0, lon: 0, dates: [{ date, value: 20.8 }] }] },
      { parameter: 'relative_humidity_2m:p', coordinates: [{ lat: 0, lon: 0, dates: [{ date, value: 60 }] }] },
      { parameter: 'msl_pressure:hPa',       coordinates: [{ lat: 0, lon: 0, dates: [{ date, value: 1015 }] }] },
      { parameter: 'wind_speed_10m:kmh',     coordinates: [{ lat: 0, lon: 0, dates: [{ date, value: 12 }] }] },
      { parameter: 'wind_gusts_10m_1h:kmh',  coordinates: [{ lat: 0, lon: 0, dates: [{ date, value: 18 }] }] },
      { parameter: 'wind_dir_10m:d',         coordinates: [{ lat: 0, lon: 0, dates: [{ date, value: 90 }] }] },
      { parameter: 'total_cloud_cover:p',    coordinates: [{ lat: 0, lon: 0, dates: [{ date, value: 20 }] }] },
      { parameter: 'visibility:km',          coordinates: [{ lat: 0, lon: 0, dates: [{ date, value: 30 }] }] },
      { parameter: 'uv:idx',                 coordinates: [{ lat: 0, lon: 0, dates: [{ date, value: 5 }] }] },
      { parameter: 'precip_1h:mm',           coordinates: [{ lat: 0, lon: 0, dates: [{ date, value: 0 }] }] },
      { parameter: 'fresh_snow_1h:cm',       coordinates: [{ lat: 0, lon: 0, dates: [{ date, value: 0 }] }] },
      { parameter: 'weather_symbol_1h:idx',  coordinates: [{ lat: 0, lon: 0, dates: [{ date, value: 1 }] }] },
    ],
  };
}
function dailyFixture(date: string) {
  return {
    data: [
      { parameter: 't_min_2m_24h:C',       coordinates: [{ lat: 0, lon: 0, dates: [{ date, value: 14 }] }] },
      { parameter: 't_max_2m_24h:C',       coordinates: [{ lat: 0, lon: 0, dates: [{ date, value: 26 }] }] },
      { parameter: 'precip_24h:mm',        coordinates: [{ lat: 0, lon: 0, dates: [{ date, value: 0.4 }] }] },
      { parameter: 'prob_precip_24h:p',    coordinates: [{ lat: 0, lon: 0, dates: [{ date, value: 30 }] }] },
      { parameter: 'wind_gusts_10m_24h:kmh', coordinates: [{ lat: 0, lon: 0, dates: [{ date, value: 35 }] }] },
      { parameter: 'uv:idx',               coordinates: [{ lat: 0, lon: 0, dates: [{ date, value: 7 }] }] },
      { parameter: 'sunrise:sql',          coordinates: [{ lat: 0, lon: 0, dates: [{ date, value: '2026-05-10 04:42:00' }] }] },
      { parameter: 'sunset:sql',           coordinates: [{ lat: 0, lon: 0, dates: [{ date, value: '2026-05-10 19:23:00' }] }] },
      { parameter: 'weather_symbol_24h:idx', coordinates: [{ lat: 0, lon: 0, dates: [{ date, value: 2 }] }] },
    ],
  };
}

describe('MeteomaticsProvider', () => {
  beforeEach(() => {
    process.env['METEOMATICS_USER'] = 'u';
    process.env['METEOMATICS_PASS'] = 'p';
  });
  afterEach(() => { vi.unstubAllGlobals(); });

  it('health.ok=true when credentials are present', async () => {
    const p = new MeteomaticsProvider();
    expect((await p.health()).ok).toBe(true);
  });

  it('refuses to call without credentials', async () => {
    delete process.env['METEOMATICS_USER'];
    const p = new MeteomaticsProvider();
    await expect(p.weather({ lat: 0, lon: 0, days: 1 })).rejects.toThrow(/missing credentials/);
  });

  it('normalizes a minimal response', async () => {
    const date = '2026-05-10T12:00:00Z';
    const fixtures = [hourlyFixture(date), dailyFixture('2026-05-10T00:00:00Z')];
    let i = 0;
    vi.stubGlobal('fetch', vi.fn(async () =>
      new Response(JSON.stringify(fixtures[i++]), { status: 200 }),
    ));

    const p = new MeteomaticsProvider();
    const w = await p.weather({ lat: 0, lon: 0, days: 1 });

    expect(w.current.temperature).toBe(21.5);
    expect(w.current.feelsLike).toBe(20.8);
    expect(w.current.humidity).toBe(60);
    expect(w.current.windDirection).toEqual({ degrees: 90, cardinal: 'E' });
    expect(w.current.condition).toBe('clear-day');

    expect(w.hourly).toHaveLength(1);
    expect(w.daily).toHaveLength(1);
    expect(w.daily[0]?.temperatureMin).toBe(14);
    expect(w.daily[0]?.temperatureMax).toBe(26);
    expect(w.daily[0]?.sunrise).toBe('2026-05-10 04:42:00');
  });

  it('reports request failures via errorRate', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('boom', { status: 503 })));
    const p = new MeteomaticsProvider();
    await expect(p.weather({ lat: 0, lon: 0, days: 1 })).rejects.toThrow(/503/);
    const h = await p.health();
    expect(h.errorRate).toBeGreaterThan(0);
  });
});
