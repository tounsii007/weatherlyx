import { z } from 'zod';

import { AirQualitySchema } from './airquality.js';
import { WeatherAlertSchema } from './alerts.js';
import { UnitsSchema } from './units.js';

/**
 * Canonical, provider-agnostic weather schema. Every adapter normalizes into this.
 * Keep numeric fields nullable when a provider may not deliver them — never invent values.
 */

export const WindDirectionSchema = z.object({
  degrees: z.number().min(0).max(360),
  cardinal: z.enum([
    'N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE',
    'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW',
  ]),
});

export const WeatherConditionCodeSchema = z.enum([
  'clear-day',
  'clear-night',
  'partly-cloudy-day',
  'partly-cloudy-night',
  'cloudy',
  'overcast',
  'fog',
  'drizzle',
  'rain',
  'heavy-rain',
  'sleet',
  'snow',
  'heavy-snow',
  'thunderstorm',
  'thunderstorm-rain',
  'hail',
  'tornado',
  'hurricane',
  'wind',
  'dust',
  'haze',
  'unknown',
]);
export type WeatherConditionCode = z.infer<typeof WeatherConditionCodeSchema>;

export const CurrentWeatherSchema = z.object({
  observedAt: z.string().datetime(),
  temperature: z.number(),
  feelsLike: z.number(),
  humidity: z.number().min(0).max(100),
  pressure: z.number().nullable(),
  dewPoint: z.number().nullable(),
  visibilityKm: z.number().nullable(),
  uvIndex: z.number().nullable(),
  cloudCover: z.number().min(0).max(100).nullable(),
  windSpeed: z.number().nullable(),
  windGust: z.number().nullable(),
  windDirection: WindDirectionSchema.nullable(),
  precipitationMm: z.number().nullable(),
  snowMm: z.number().nullable(),
  condition: WeatherConditionCodeSchema,
  icon: z.string(),
  isDay: z.boolean(),
});

export const HourlyPointSchema = z.object({
  time: z.string().datetime(),
  temperature: z.number(),
  feelsLike: z.number().nullable(),
  precipitationMm: z.number().nullable(),
  precipitationProbability: z.number().min(0).max(100).nullable(),
  windSpeed: z.number().nullable(),
  windGust: z.number().nullable(),
  cloudCover: z.number().min(0).max(100).nullable(),
  humidity: z.number().min(0).max(100).nullable(),
  /** Mean sea-level pressure (hPa). Drives the pressure-trend indicator on
   *  the dashboards — comparing now vs. T+3h tells us if pressure is rising
   *  (clearing) or falling (storm incoming). */
  pressure: z.number().nullable().default(null),
  uvIndex: z.number().nullable(),
  condition: WeatherConditionCodeSchema,
  icon: z.string(),
  isDay: z.boolean(),
});

export const DailyPointSchema = z.object({
  date: z.string(), // YYYY-MM-DD
  temperatureMin: z.number(),
  temperatureMax: z.number(),
  precipitationMm: z.number().nullable(),
  precipitationProbability: z.number().min(0).max(100).nullable(),
  windSpeedMax: z.number().nullable(),
  uvIndexMax: z.number().nullable(),
  sunrise: z.string().datetime().nullable(),
  sunset: z.string().datetime().nullable(),
  moonPhase: z.number().min(0).max(1).nullable(),
  condition: WeatherConditionCodeSchema,
  icon: z.string(),
  summary: z.string().nullable(),
});

/**
 * One step of the minute-scale nowcast. Providers deliver these at 1-min
 * (OpenWeatherMap) or 15-min (Open-Meteo `minutely_15`) resolution; the field
 * name stays resolution-agnostic and the UI derives the step size from the gap
 * between `time`s. Precipitation is an instantaneous rate in mm/h so a 1-min and
 * a 15-min step are directly comparable on the same axis.
 */
export const MinutelyPointSchema = z.object({
  time: z.string().datetime(),
  /** Precipitation rate, mm/h. 0 = dry. Never null inside a populated series. */
  precipitationMm: z.number(),
  /** 0–100 when the provider supplies a per-step probability, else null. */
  precipitationProbability: z.number().min(0).max(100).nullable().default(null),
});
export type MinutelyPoint = z.infer<typeof MinutelyPointSchema>;

export const SourceMetaSchema = z.object({
  source: z.string(),                // provider name
  ageSeconds: z.number().nonnegative(),
  stale: z.boolean(),
  fallbackChain: z.array(z.string()).default([]),
});

export const WeatherResponseSchema = z.object({
  units: UnitsSchema,
  locale: z.string(),
  place: z.object({
    id: z.union([z.number(), z.string()]).nullable(),
    name: z.string(),
    country: z.string(),
    countryCode: z.string().length(2).nullable(),
    admin1: z.string().nullable(),
    timezone: z.string(),
    lat: z.number(),
    lon: z.number(),
  }),
  current: CurrentWeatherSchema,
  hourly: z.array(HourlyPointSchema),
  daily: z.array(DailyPointSchema),
  /** Minute-scale precipitation nowcast for the next ~1–2h. `null` when no
   *  provider can deliver high-resolution nowcast for these coords. Drives the
   *  "rain starting in X min" card. Empty-but-non-null means "checked, all dry". */
  minutely: z.array(MinutelyPointSchema).nullable().default(null),
  /** Air quality + pollen — null when the provider can't deliver it for these
   *  coords, the call timed out, or the user is on a tier that doesn't include it. */
  airQuality: AirQualitySchema.nullable().default(null),
  /** Active severe-weather alerts at this point. Empty array when none.
   *  Populated from the alerts table (NOAA / Meteoalarm / etc. via worker).
   *  Surfaced here so the UI can render a banner without a second fetch. */
  alerts: z.array(WeatherAlertSchema).default([]),
  meta: SourceMetaSchema,
});

export type CurrentWeather = z.infer<typeof CurrentWeatherSchema>;
export type HourlyPoint = z.infer<typeof HourlyPointSchema>;
export type DailyPoint = z.infer<typeof DailyPointSchema>;
export type WeatherResponse = z.infer<typeof WeatherResponseSchema>;
export type WindDirection = z.infer<typeof WindDirectionSchema>;
export type SourceMeta = z.infer<typeof SourceMetaSchema>;
