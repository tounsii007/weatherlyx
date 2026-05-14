import { describe, expect, it, vi } from 'vitest';

import { TripPlannerService } from '../../src/premium/trip-planner.service.js';

/**
 * Trip risk is purely additive — we exercise the scoring rules by feeding a
 * weather stub that returns the conditions we want at the midpoint hour.
 */
function stubWeather(condition: string, extras: Record<string, unknown> = {}) {
  return {
    getWeather: vi.fn(async () => ({
      current: { observedAt: '2026-05-10T10:00:00Z', temperature: 18, condition },
      hourly: [
        {
          time: '2026-05-10T12:00:00Z',
          temperature: 18,
          condition,
          precipitationMm: 0,
          windSpeed: 10,
          windGust: 15,
          cloudCover: 30,
          ...extras,
        },
      ],
      daily: [],
    })),
  } as any;
}

describe('TripPlannerService', () => {
  const leg = {
    name: 'Berlin → Munich',
    departAt: '2026-05-10T12:00:00Z',
    from: { lat: 52.52, lon: 13.4 },
    to:   { lat: 48.13, lon: 11.58 },
    durationMinutes: 240,
  };

  it('returns "low" risk for a calm clear day', async () => {
    const svc = new TripPlannerService(stubWeather('clear-day'));
    const [r] = await svc.score([leg]);
    expect(r?.riskBand).toBe('low');
    expect(r?.riskScore).toBeLessThan(20);
  });

  it('flags thunderstorms as extreme risk', async () => {
    const svc = new TripPlannerService(stubWeather('thunderstorm-rain', {
      precipitationMm: 5, windGust: 50,
    }));
    const [r] = await svc.score([leg]);
    expect(r?.riskBand).toMatch(/extreme|high/);
    expect(r?.reasons).toContain('thunderstorms forecast');
  });

  it('flags heavy snow + subzero', async () => {
    const svc = new TripPlannerService(stubWeather('heavy-snow', {
      temperature: -8, precipitationMm: 2, windGust: 40,
    }));
    const [r] = await svc.score([leg]);
    expect(r?.reasons).toContain('snow');
    expect(r?.reasons).toContain('subzero temperature');
  });
});
