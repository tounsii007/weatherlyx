import type { WeatherConditionCode } from '@weatherlyx/shared';
import { describe, it, expect } from 'vitest';

import { conditionFromCode, paletteFromCanonical } from './useWeatherTheme';

describe('paletteFromCanonical', () => {
  it('passes through palettes that match by name', () => {
    // Only codes that are members of BOTH the canonical
    // WeatherConditionCode and the WeatherCondition palette set —
    // their paletteFromCanonical output is the identity.
    const passthrough: WeatherConditionCode[] = [
      'clear-day', 'clear-night', 'partly-cloudy-day', 'partly-cloudy-night',
      'cloudy', 'rain', 'snow', 'sleet', 'fog', 'thunderstorm',
    ];
    for (const code of passthrough) {
      expect(paletteFromCanonical(code)).toBe(code);
    }
  });

  it('maps similar variants onto their closest palette sibling', () => {
    expect(paletteFromCanonical('overcast')).toBe('cloudy');
    expect(paletteFromCanonical('drizzle')).toBe('showers');
    expect(paletteFromCanonical('heavy-rain')).toBe('rain');
    expect(paletteFromCanonical('heavy-snow')).toBe('snow');
    expect(paletteFromCanonical('thunderstorm-rain')).toBe('thunderstorm');
    expect(paletteFromCanonical('hail')).toBe('sleet');
    expect(paletteFromCanonical('tornado')).toBe('thunderstorm');
    expect(paletteFromCanonical('hurricane')).toBe('thunderstorm');
    expect(paletteFromCanonical('wind')).toBe('windy');
    expect(paletteFromCanonical('dust')).toBe('fog');
    expect(paletteFromCanonical('haze')).toBe('fog');
  });

  it('falls back to cloudy for unknown codes', () => {
    expect(paletteFromCanonical('unknown')).toBe('cloudy');
  });
});

describe('conditionFromCode (WMO numeric codes)', () => {
  it('maps clear sky → clear-day / clear-night', () => {
    expect(conditionFromCode(0, false)).toBe('clear-day');
    expect(conditionFromCode(0, true)).toBe('clear-night');
  });

  it('maps partly cloudy correctly by time-of-day', () => {
    expect(conditionFromCode(1, false)).toBe('partly-cloudy-day');
    expect(conditionFromCode(2, true)).toBe('partly-cloudy-night');
  });

  it('maps overcast', () => {
    expect(conditionFromCode(3)).toBe('cloudy');
  });

  it('maps fog codes', () => {
    expect(conditionFromCode(45)).toBe('fog');
    expect(conditionFromCode(48)).toBe('fog');
  });

  it('maps drizzle range to showers', () => {
    expect(conditionFromCode(51)).toBe('showers');
    expect(conditionFromCode(57)).toBe('showers');
  });

  it('maps rain range', () => {
    expect(conditionFromCode(61)).toBe('rain');
    expect(conditionFromCode(67)).toBe('rain');
  });

  it('maps snow range', () => {
    expect(conditionFromCode(71)).toBe('snow');
    expect(conditionFromCode(86)).toBe('snow');
  });

  it('maps shower range', () => {
    expect(conditionFromCode(80)).toBe('showers');
    expect(conditionFromCode(82)).toBe('showers');
  });

  it('maps thunderstorm range', () => {
    expect(conditionFromCode(95)).toBe('thunderstorm');
    expect(conditionFromCode(99)).toBe('thunderstorm');
  });

  it('defaults to cloudy for unknown codes', () => {
    expect(conditionFromCode(123)).toBe('cloudy');
    expect(conditionFromCode(-1)).toBe('cloudy');
  });
});
