import type { WeatherConditionCode } from '../types/weather.js';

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
 * Short human-readable English label per condition. Used by notification
 * senders (daily summary, rain-start) that compose a one-line forecast string
 * server-side. UI surfaces localize via their own i18n catalogs; this is the
 * fallback/source label and stays intentionally terse.
 */
export const conditionToLabel: Record<WeatherConditionCode, string> = {
  'clear-day': 'Clear',
  'clear-night': 'Clear',
  'partly-cloudy-day': 'Partly cloudy',
  'partly-cloudy-night': 'Partly cloudy',
  cloudy: 'Cloudy',
  overcast: 'Overcast',
  fog: 'Fog',
  drizzle: 'Drizzle',
  rain: 'Rain',
  'heavy-rain': 'Heavy rain',
  sleet: 'Sleet',
  snow: 'Snow',
  'heavy-snow': 'Heavy snow',
  thunderstorm: 'Thunderstorm',
  'thunderstorm-rain': 'Thunderstorms',
  hail: 'Hail',
  tornado: 'Tornado',
  hurricane: 'Hurricane',
  wind: 'Windy',
  dust: 'Dust',
  haze: 'Haze',
  unknown: 'Mixed',
};

/**
 * HSL gradient stops per condition. We use HSL component strings (no `hsl()` wrapper)
 * so they can be embedded as CSS-vars OR formatted into runtime style props.
 *
 * Order: [lighter top-left stop, darker bottom-right stop].
 */
export const conditionToGradient: Record<WeatherConditionCode, [string, string]> = {
  'clear-day':           ['199 95% 60%', '45 95% 70%'],
  'clear-night':         ['230 60% 18%', '222 47% 8%'],
  'partly-cloudy-day':   ['199 90% 60%', '210 30% 80%'],
  'partly-cloudy-night': ['224 65% 28%', '215 25% 30%'],
  cloudy:                ['215 20% 70%', '215 20% 60%'],
  overcast:              ['215 16% 50%', '215 16% 38%'],
  fog:                   ['210 20% 75%', '210 14% 55%'],
  drizzle:               ['203 80% 50%', '215 20% 40%'],
  rain:                  ['208 80% 35%', '215 25% 25%'],
  'heavy-rain':          ['230 60% 25%', '222 47% 12%'],
  sleet:                 ['190 60% 45%', '215 20% 35%'],
  snow:                  ['199 90% 88%', '210 40% 96%'],
  'heavy-snow':          ['199 90% 92%', '210 30% 99%'],
  thunderstorm:          ['262 60% 30%', '222 47% 8%'],
  'thunderstorm-rain':   ['262 55% 28%', '215 30% 18%'],
  hail:                  ['185 60% 40%', '215 25% 30%'],
  tornado:               ['0 0% 18%', '0 0% 8%'],
  hurricane:             ['350 60% 25%', '0 0% 10%'],
  wind:                  ['190 75% 55%', '210 25% 50%'],
  dust:                  ['30 60% 40%', '30 70% 55%'],
  haze:                  ['38 80% 70%', '38 30% 60%'],
  unknown:               ['215 16% 45%', '215 16% 28%'],
};
