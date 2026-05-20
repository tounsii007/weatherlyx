'use client';

import { useEffect } from 'react';

/**
 * Maps a high-level weather condition to a CSS-variable palette that the rest
 * of the design system picks up (Button[variant=weather], Pill[tone=weather],
 * .text-weather, .bg-weather/15, shadow-glow, etc.).
 *
 * Apple Weather and Carrot both retint the entire UI based on the current
 * condition.  Setting two CSS vars on `documentElement` is cheap, animates via
 * the global `transition-colors` rules, and survives route changes for free.
 */
export type WeatherCondition =
  | 'clear-day'
  | 'clear-night'
  | 'partly-cloudy-day'
  | 'partly-cloudy-night'
  | 'cloudy'
  | 'rain'
  | 'showers'
  | 'thunderstorm'
  | 'snow'
  | 'sleet'
  | 'fog'
  | 'hot'
  | 'cold'
  | 'windy';

interface Palette { accent: string; glow: string }

// All palettes are HSL *triplets* (no `hsl()` wrapper) so Tailwind's
// `hsl(var(--weather-accent) / 0.15)` patterns work.
const PALETTES: Record<WeatherCondition, Palette> = {
  'clear-day':         { accent: '38 95% 62%',  glow: '40 100% 68%' },  // golden sun
  'clear-night':       { accent: '230 60% 70%', glow: '240 80% 65%' },  // indigo moonlight
  'partly-cloudy-day': { accent: '199 89% 65%', glow: '200 100% 70%' }, // sky blue
  'partly-cloudy-night': { accent: '220 50% 65%', glow: '230 60% 60%' },
  cloudy:              { accent: '210 14% 70%', glow: '210 20% 65%' },  // slate
  rain:                { accent: '210 80% 60%', glow: '215 90% 55%' },  // deep blue
  showers:             { accent: '195 75% 58%', glow: '200 85% 55%' },
  thunderstorm:        { accent: '265 70% 65%', glow: '270 85% 58%' },  // electric violet
  snow:                { accent: '195 25% 88%', glow: '200 40% 90%' },  // ice white
  sleet:               { accent: '200 30% 75%', glow: '205 40% 72%' },
  fog:                 { accent: '210 8% 75%',  glow: '210 10% 70%' },
  hot:                 { accent: '15 90% 60%',  glow: '20 100% 58%' },  // ember
  cold:                { accent: '200 100% 65%', glow: '205 100% 60%' },
  windy:               { accent: '180 45% 60%', glow: '180 60% 58%' },
};

/**
 * Apply a weather palette to `:root` for the lifetime of the component.
 * Pass `null` to reset to defaults.
 */
export function useWeatherTheme(condition: WeatherCondition | null | undefined) {
  useEffect(() => {
    const root = document.documentElement;
    if (!condition) {
      root.style.removeProperty('--weather-accent');
      root.style.removeProperty('--weather-glow');
      return;
    }
    const p = PALETTES[condition];
    root.style.setProperty('--weather-accent', p.accent);
    root.style.setProperty('--weather-glow', p.glow);
    return () => {
      root.style.removeProperty('--weather-accent');
      root.style.removeProperty('--weather-glow');
    };
  }, [condition]);
}

/**
 * Resolve a `WeatherCondition` from a numeric icon code returned by our
 * weather adapters.  Codes follow the WMO convention used by Open-Meteo
 * (https://open-meteo.com/en/docs#weathervariables); other providers are
 * mapped onto these by the backend.
 *
 * `isNight` should come from the API response's `isDay === false` flag.
 */
export function conditionFromCode(code: number, isNight = false): WeatherCondition {
  if (code === 0) return isNight ? 'clear-night' : 'clear-day';
  if (code === 1 || code === 2) return isNight ? 'partly-cloudy-night' : 'partly-cloudy-day';
  if (code === 3) return 'cloudy';
  if (code === 45 || code === 48) return 'fog';
  if (code >= 51 && code <= 57) return 'showers';
  if (code >= 61 && code <= 67) return 'rain';
  if (code >= 71 && code <= 77) return 'snow';
  if (code >= 80 && code <= 82) return 'showers';
  if (code === 85 || code === 86) return 'snow';
  if (code >= 95 && code <= 99) return 'thunderstorm';
  return 'cloudy';
}
