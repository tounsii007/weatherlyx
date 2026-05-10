import { z } from 'zod';

export const PlaceSchema = z.object({
  id: z.number(),
  name: z.string(),
  asciiName: z.string(),
  countryCode: z.string().length(2),
  country: z.string(),
  admin1: z.string().nullable(),
  admin2: z.string().nullable(),
  population: z.number().nullable(),
  featureClass: z.string().nullable(),
  timezone: z.string(),
  lat: z.number(),
  lon: z.number(),
  popularity: z.number().int().nonnegative(),
});

export const PlaceSuggestionSchema = PlaceSchema.extend({
  highlight: z.string().optional(),
  distanceKm: z.number().optional(),
});

export const PlaceSearchQuerySchema = z.object({
  q: z.string().min(1).max(120),
  lang: z.string().min(2).max(8).default('en'),
  limit: z.number().int().min(1).max(20).default(10),
  near: z
    .object({
      lat: z.number().min(-90).max(90),
      lon: z.number().min(-180).max(180),
    })
    .optional(),
});

export type Place = z.infer<typeof PlaceSchema>;
export type PlaceSuggestion = z.infer<typeof PlaceSuggestionSchema>;
export type PlaceSearchQuery = z.infer<typeof PlaceSearchQuerySchema>;
