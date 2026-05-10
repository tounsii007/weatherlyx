import { z } from 'zod';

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
});
export type AirQuality = z.infer<typeof AirQualitySchema>;
