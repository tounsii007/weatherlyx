import { z } from 'zod';

export const UnitsSchema = z.object({
  temperature: z.enum(['c', 'f']),
  wind: z.enum(['kmh', 'ms', 'mph', 'kn', 'bft']),
  precipitation: z.enum(['mm', 'in']),
  pressure: z.enum(['hpa', 'inhg', 'mmhg']),
  distance: z.enum(['km', 'mi']),
});
export type Units = z.infer<typeof UnitsSchema>;

export const DEFAULT_UNITS_METRIC: Units = {
  temperature: 'c',
  wind: 'kmh',
  precipitation: 'mm',
  pressure: 'hpa',
  distance: 'km',
};

export const DEFAULT_UNITS_IMPERIAL: Units = {
  temperature: 'f',
  wind: 'mph',
  precipitation: 'in',
  pressure: 'inhg',
  distance: 'mi',
};
