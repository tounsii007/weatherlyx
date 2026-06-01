import type { AirQuality, HourlyPoint, SourceMeta } from '@weatherlyx/shared';
import type { useTranslations } from 'next-intl';
import { describe, expect, it } from 'vitest';

import {
  dayLengthLabel,
  dominantPollutant,
  localizedSourceLabels,
  moonIllumination,
  moonPhaseGlyph,
  peakUvHour,
  pressureTrend,
  trendLabel,
  uvHint,
  uvTone,
  visibilityCategory,
} from './weather-helpers';

/**
 * Unit tests for the city dashboard's pure helper module. These are number /
 * string transforms with no DOM and no server dependency, so they run in the
 * plain `node` vitest environment.
 *
 * `useTranslations` is only imported as a *type* by the module, so we hand it a
 * structurally-compatible fake `t`: it echoes the key (and any interpolated
 * `value`) and exposes `.has()` for the branches that probe key existence.
 */
type Params = Record<string, string | number> | undefined;
function fakeT(known: Set<string> = new Set()) {
  const t = ((key: string, params?: Params) => {
    if (params && 'value' in params) return `${key}:${params.value}`;
    if (params && 'baseline' in params) return `${key}:${params.baseline}`;
    return key;
  }) as unknown as ReturnType<typeof useTranslations> & {
    has: (k: string) => boolean;
  };
  (t as unknown as { has: (k: string) => boolean }).has = (k: string) => known.has(k);
  return t;
}

/** Minimal HourlyPoint factory — only the fields a given helper reads matter. */
function hour(partial: Partial<HourlyPoint>): HourlyPoint {
  return {
    time: '2026-06-01T12:00:00.000Z',
    temperature: 20,
    feelsLike: 20,
    precipitationMm: 0,
    precipitationProbability: 0,
    windSpeed: 5,
    windGust: 8,
    cloudCover: 10,
    humidity: 50,
    pressure: 1013,
    uvIndex: 0,
    condition: 'clear-day',
    icon: 'sun',
    isDay: true,
    ...partial,
  } as HourlyPoint;
}

describe('uvHint', () => {
  it('returns undefined for null', () => {
    expect(uvHint(null)).toBeUndefined();
  });
  it('maps each band', () => {
    expect(uvHint(0)).toBe('Low');
    expect(uvHint(2)).toBe('Low');
    expect(uvHint(3)).toBe('Moderate');
    expect(uvHint(6)).toBe('High');
    expect(uvHint(8)).toBe('Very high');
    expect(uvHint(11)).toBe('Extreme');
    expect(uvHint(15)).toBe('Extreme');
  });
});

describe('uvTone', () => {
  it('neutral for null', () => {
    expect(uvTone(null)).toBe('neutral');
  });
  it('escalates with index', () => {
    expect(uvTone(0)).toBe('success');
    expect(uvTone(2)).toBe('success');
    expect(uvTone(3)).toBe('warning');
    expect(uvTone(6)).toBe('warning');
    expect(uvTone(8)).toBe('danger');
    expect(uvTone(12)).toBe('danger');
  });
});

describe('moonPhaseGlyph', () => {
  it('returns the placeholder for null', () => {
    expect(moonPhaseGlyph(null)).toEqual({ symbol: '·', label: '—' });
  });
  it('maps new / full moon', () => {
    expect(moonPhaseGlyph(0).label).toBe('New moon');
    expect(moonPhaseGlyph(0.5).label).toBe('Full moon');
  });
  it('wraps phase=1 back to new moon', () => {
    // round(1*8)=8, %8 = 0 → first bucket
    expect(moonPhaseGlyph(1).label).toBe('New moon');
  });
  it('never indexes out of bounds for the upper quarter', () => {
    const g = moonPhaseGlyph(0.78);
    expect(g.symbol).toBeTruthy();
    expect(g.label).not.toBe('—');
  });
});

describe('moonIllumination', () => {
  it('null in → null out', () => {
    expect(moonIllumination(null)).toBeNull();
  });
  it('0% at new moon, 100% at full', () => {
    expect(moonIllumination(0)).toBe(0);
    expect(moonIllumination(0.5)).toBe(100);
  });
  it('~50% at the quarters', () => {
    expect(moonIllumination(0.25)).toBe(50);
    expect(moonIllumination(0.75)).toBe(50);
  });
});

describe('dayLengthLabel', () => {
  it('formats hours and minutes', () => {
    const sunrise = new Date('2026-06-01T05:30:00Z');
    const sunset = new Date('2026-06-01T18:54:00Z');
    expect(dayLengthLabel(sunrise, sunset)).toBe('13h 24m');
  });
  it('clamps a reversed pair to 0h 0m rather than going negative', () => {
    const a = new Date('2026-06-01T18:00:00Z');
    const b = new Date('2026-06-01T06:00:00Z');
    expect(dayLengthLabel(a, b)).toBe('0h 0m');
  });
  it('handles an exact-hour span', () => {
    const a = new Date('2026-06-01T06:00:00Z');
    const b = new Date('2026-06-01T18:00:00Z');
    expect(dayLengthLabel(a, b)).toBe('12h 0m');
  });
});

describe('pressureTrend', () => {
  it('returns null when current pressure is null', () => {
    expect(pressureTrend(null, [hour({}), hour({}), hour({}), hour({})])).toBeNull();
  });
  it('returns null with fewer than 4 hourly points', () => {
    expect(pressureTrend(1013, [hour({}), hour({}), hour({})])).toBeNull();
  });
  it('returns null when the +3h pressure is null', () => {
    const hrs = [hour({}), hour({}), hour({}), hour({ pressure: null })];
    expect(pressureTrend(1013, hrs)).toBeNull();
  });
  it('detects rising (>+0.5 hPa)', () => {
    const hrs = [hour({}), hour({}), hour({}), hour({ pressure: 1015 })];
    expect(pressureTrend(1013, hrs)).toBe('rising');
  });
  it('detects falling (<-0.5 hPa)', () => {
    const hrs = [hour({}), hour({}), hour({}), hour({ pressure: 1010 })];
    expect(pressureTrend(1014, hrs)).toBe('falling');
  });
  it('reads as steady inside the ±0.5 deadband', () => {
    const hrs = [hour({}), hour({}), hour({}), hour({ pressure: 1013.3 })];
    expect(pressureTrend(1013, hrs)).toBe('steady');
  });
  it('boundary: exactly +0.5 is steady (strict >)', () => {
    const hrs = [hour({}), hour({}), hour({}), hour({ pressure: 1013.5 })];
    expect(pressureTrend(1013, hrs)).toBe('steady');
  });
});

describe('trendLabel', () => {
  it('uses the translated key when present', () => {
    const t = fakeT(new Set(['weather.pressureTrend.rising']));
    expect(trendLabel('rising', t)).toBe('weather.pressureTrend.rising');
  });
  it('falls back to the raw trend word when no translation exists', () => {
    const t = fakeT(new Set());
    expect(trendLabel('falling', t)).toBe('falling');
  });
});

describe('visibilityCategory', () => {
  it('undefined for null', () => {
    expect(visibilityCategory(null)).toBeUndefined();
  });
  it('bands by kilometres', () => {
    expect(visibilityCategory(25)).toBe('Excellent');
    expect(visibilityCategory(20)).toBe('Excellent');
    expect(visibilityCategory(10)).toBe('Good');
    expect(visibilityCategory(4)).toBe('Moderate');
    expect(visibilityCategory(1)).toBe('Poor');
    expect(visibilityCategory(0)).toBe('Poor');
  });
});

describe('peakUvHour', () => {
  it('null when there is no hourly data', () => {
    expect(peakUvHour(undefined, 'en-US')).toBeNull();
    expect(peakUvHour([], 'en-US')).toBeNull();
  });
  it('null when UV never rises to 1', () => {
    const hrs = [hour({ uvIndex: 0 }), hour({ uvIndex: 0.4 }), hour({ uvIndex: null })];
    expect(peakUvHour(hrs, 'en-US')).toBeNull();
  });
  it('finds the max-UV hour and rounds the value', () => {
    const hrs = [
      hour({ time: '2026-06-01T09:00:00Z', uvIndex: 2 }),
      hour({ time: '2026-06-01T13:00:00Z', uvIndex: 7.6 }),
      hour({ time: '2026-06-01T17:00:00Z', uvIndex: 3 }),
    ];
    const res = peakUvHour(hrs, 'en-US');
    expect(res).not.toBeNull();
    expect(res!.value).toBe(8); // 7.6 → 8
    expect(typeof res!.time).toBe('string');
    expect(res!.time.length).toBeGreaterThan(0);
  });
  it('only scans the first 24 hours', () => {
    const early = Array.from({ length: 24 }, (_, i) =>
      hour({ time: `2026-06-01T${String(i).padStart(2, '0')}:00:00Z`, uvIndex: 3 }),
    );
    // A spike at hour 25 must be ignored.
    const hrs = [...early, hour({ time: '2026-06-02T01:00:00Z', uvIndex: 11 })];
    const res = peakUvHour(hrs, 'en-US');
    expect(res!.value).toBe(3);
  });
});

describe('dominantPollutant', () => {
  const base: AirQuality = {
    observedAt: '2026-06-01T12:00:00Z',
    aqi: 30,
    aqiScale: 'eu-eaqi',
    category: 'moderate',
    pm25: null,
    pm10: null,
    o3: null,
    no2: null,
    so2: null,
    co: null,
    pollen: null,
    hourly: null,
  };
  it('null when no pollutant concentrations are present', () => {
    expect(dominantPollutant(base)).toBeNull();
  });
  it('picks the species with the highest burden ratio', () => {
    // pm25 ratio 30/35≈0.86 ; o3 ratio 90/100=0.9 → O3 wins
    expect(dominantPollutant({ ...base, pm25: 30, o3: 90 })).toBe('O₃');
  });
  it('normalises so a small absolute CO does not dominate', () => {
    // co 200/4000=0.05 vs pm25 20/35≈0.57 → PM2.5
    expect(dominantPollutant({ ...base, co: 200, pm25: 20 })).toBe('PM2.5');
  });
  it('returns the single present species', () => {
    expect(dominantPollutant({ ...base, no2: 50 })).toBe('NO₂');
  });
});

describe('localizedSourceLabels', () => {
  const meta = (ageSeconds: number): SourceMeta => ({
    source: 'open-meteo',
    ageSeconds,
    stale: false,
    fallbackChain: [],
  });

  it('returns the static label keys plus a derived updatedLabel', () => {
    const out = localizedSourceLabels(fakeT(), 'en-US', meta(240));
    expect(out.sourceLabel).toBe('forecast.source.label');
    expect(out.blendedLabel).toBe('forecast.source.blended');
    expect(out.cachedLabel).toBe('forecast.source.cached');
    expect(out.updatedLabel).toContain('forecast.source.updatedMinutes');
  });

  it('says "just now" under a minute', () => {
    const out = localizedSourceLabels(fakeT(), 'en-US', meta(20));
    expect(out.updatedLabel).toBe('forecast.source.updatedJustNow');
  });

  it('switches to the hours phrase past 60 minutes', () => {
    const out = localizedSourceLabels(fakeT(), 'en-US', meta(2 * 3600));
    expect(out.updatedLabel).toContain('forecast.source.updatedHours');
  });

  it('does not throw on a bogus locale (falls back to en for relative time)', () => {
    expect(() => localizedSourceLabels(fakeT(), 'not-a-locale', meta(300))).not.toThrow();
  });
});
