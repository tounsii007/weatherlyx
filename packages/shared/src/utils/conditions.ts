import type { WeatherConditionCode } from '../types/weather';

/**
 * Map WMO weather codes (Open-Meteo standard) to our canonical condition codes.
 * Each weather provider has its own mapper that converges here.
 */
export function wmoToCondition(wmo: number, isDay: boolean): WeatherConditionCode {
  if (wmo === 0) return isDay ? 'clear-day' : 'clear-night';
  if (wmo === 1 || wmo === 2) return isDay ? 'partly-cloudy-day' : 'partly-cloudy-night';
  if (wmo === 3) return 'overcast';
  if (wmo === 45 || wmo === 48) return 'fog';
  if (wmo >= 51 && wmo <= 57) return 'drizzle';
  if (wmo === 61 || wmo === 63 || wmo === 80 || wmo === 81) return 'rain';
  if (wmo === 65 || wmo === 82) return 'heavy-rain';
  if (wmo === 66 || wmo === 67) return 'sleet';
  if (wmo === 71 || wmo === 73 || wmo === 85) return 'snow';
  if (wmo === 75 || wmo === 86) return 'heavy-snow';
  if (wmo === 95) return 'thunderstorm';
  if (wmo === 96 || wmo === 99) return 'thunderstorm-rain';
  return 'unknown';
}

export const conditionToIcon: Record<WeatherConditionCode, string> = {
  'clear-day': 'sun',
  'clear-night': 'moon',
  'partly-cloudy-day': 'cloud-sun',
  'partly-cloudy-night': 'cloud-moon',
  cloudy: 'cloud',
  overcast: 'clouds',
  fog: 'fog',
  drizzle: 'cloud-drizzle',
  rain: 'cloud-rain',
  'heavy-rain': 'cloud-rain-heavy',
  sleet: 'cloud-sleet',
  snow: 'cloud-snow',
  'heavy-snow': 'cloud-snow-heavy',
  thunderstorm: 'cloud-lightning',
  'thunderstorm-rain': 'cloud-lightning-rain',
  hail: 'cloud-hail',
  tornado: 'tornado',
  hurricane: 'hurricane',
  wind: 'wind',
  dust: 'dust',
  haze: 'haze',
  unknown: 'circle-help',
};

/**
 * Color/gradient suggestion for animated backgrounds.
 * Returned as Tailwind-compatible token names; the design system maps tokens to actual colors.
 */
export const conditionToGradient: Record<WeatherConditionCode, [string, string]> = {
  'clear-day':           ['sky-300', 'amber-200'],
  'clear-night':         ['indigo-900', 'slate-800'],
  'partly-cloudy-day':   ['sky-400', 'slate-200'],
  'partly-cloudy-night': ['indigo-800', 'slate-600'],
  cloudy:                ['slate-400', 'slate-300'],
  overcast:              ['slate-500', 'slate-400'],
  fog:                   ['slate-300', 'slate-200'],
  drizzle:               ['sky-500', 'slate-400'],
  rain:                  ['sky-700', 'slate-600'],
  'heavy-rain':          ['indigo-800', 'slate-700'],
  sleet:                 ['cyan-600', 'slate-500'],
  snow:                  ['sky-200', 'slate-100'],
  'heavy-snow':          ['sky-300', 'white'],
  thunderstorm:          ['violet-900', 'slate-900'],
  'thunderstorm-rain':   ['violet-900', 'slate-800'],
  hail:                  ['cyan-700', 'slate-600'],
  tornado:               ['neutral-800', 'neutral-900'],
  hurricane:             ['neutral-800', 'rose-900'],
  wind:                  ['cyan-400', 'slate-300'],
  dust:                  ['amber-700', 'amber-500'],
  haze:                  ['amber-300', 'slate-300'],
  unknown:               ['slate-500', 'slate-400'],
};
