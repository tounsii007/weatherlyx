import { z } from 'zod';

export const AlertSeveritySchema = z.enum([
  'minor',
  'moderate',
  'severe',
  'extreme',
  'unknown',
]);

export const AlertCategorySchema = z.enum([
  'thunderstorm',
  'tornado',
  'flood',
  'snow',
  'ice',
  'heat',
  'cold',
  'wind',
  'fog',
  'fire',
  'air-quality',
  'other',
]);

export const WeatherAlertSchema = z.object({
  id: z.string(),
  source: z.string(),
  severity: AlertSeveritySchema,
  category: AlertCategorySchema,
  certainty: z.enum(['observed', 'likely', 'possible', 'unknown']),
  startsAt: z.string().datetime(),
  endsAt: z.string().datetime().nullable(),
  headline: z.string(),
  body: z.string(),
  areas: z.array(z.string()),
});
export type WeatherAlert = z.infer<typeof WeatherAlertSchema>;
export type AlertSeverity = z.infer<typeof AlertSeveritySchema>;
export type AlertCategory = z.infer<typeof AlertCategorySchema>;
