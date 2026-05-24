import { z } from 'zod';

/** Single hour in the AQI trend — keep it tiny because we send up to 24 of them. */
export const AirQualityHourSchema = z.object({
  time: z.string().datetime(),
  aqi: z.number().nullable(),
  pm25: z.number().nullable(),
  pm10: z.number().nullable(),
});
export type AirQualityHour = z.infer<typeof AirQualityHourSchema>;

export const AirQualitySchema = z.object({
  observedAt: z.string().datetime(),
  aqi: z.number(),                // US EPA scale by default
  aqiScale: z.enum(['us-epa', 'eu-eaqi']),
  category: z.enum([
    'good', 'moderate', 'unhealthy-sg', 'unhealthy', 'very-unhealthy', 'hazardous',
  ]),
  pm25: z.number().nullable(),
  pm10: z.number().nullable(),
  o3: z.number().nullable(),
  no2: z.number().nullable(),
  so2: z.number().nullable(),
  co: z.number().nullable(),
  pollen: z
    .object({
      grass: z.number().nullable(),
      tree: z.number().nullable(),
      weed: z.number().nullable(),
    })
    .nullable(),
  /** Next-24h forecast — `null` when the provider only delivers current AQI.
   *  Used by the UI to render a sparkline beneath the AQI tile. */
  hourly: z.array(AirQualityHourSchema).nullable().default(null),
});
export type AirQuality = z.infer<typeof AirQualitySchema>;
