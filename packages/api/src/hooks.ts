import { useQuery, useMutation, type UseQueryOptions } from '@tanstack/react-query';
import type { WeatherResponse, PlaceSuggestion } from '@weatherlyx/shared';

import { type WeatherlyClient } from './client';
import { queryKeys } from './query-keys';

export interface UseWeatherArgs {
  client: WeatherlyClient;
  placeId?: number;
  lat?: number;
  lon?: number;
  enabled?: boolean;
}

export function useWeather(
  { client, placeId, lat, lon, enabled = true }: UseWeatherArgs,
  opts?: Omit<UseQueryOptions<WeatherResponse>, 'queryKey' | 'queryFn'>,
) {
  // exactOptionalPropertyTypes forbids `{ placeId: undefined }`. Build the
  // arg object with only the keys that are actually set.
  const args: { placeId?: number; lat?: number; lon?: number } = {};
  if (placeId !== undefined) args.placeId = placeId;
  if (lat !== undefined) args.lat = lat;
  if (lon !== undefined) args.lon = lon;
  return useQuery<WeatherResponse>({
    queryKey: queryKeys.weather(args),
    queryFn: () => client.getWeather(args),
    enabled: enabled && (placeId !== undefined || (lat !== undefined && lon !== undefined)),
    staleTime: 5 * 60_000,
    gcTime: 30 * 60_000,
    refetchOnWindowFocus: 'always',
    ...opts,
  });
}

export function usePlaceSearch(
  client: WeatherlyClient,
  q: string,
  lang: string,
  /** Optional user coords — when supplied, the server ranks matches near this
   *  point higher so "Berl" returns the closest Berlin first. */
  near?: { lat: number; lon: number } | null,
) {
  const key = near
    ? queryKeys.places.search(`${q}|near=${near.lat.toFixed(1)},${near.lon.toFixed(1)}`, lang)
    : queryKeys.places.search(q, lang);
  return useQuery<PlaceSuggestion[]>({
    queryKey: key,
    queryFn: () => client.searchPlaces(q, near ? { lang, near } : { lang }),
    enabled: q.trim().length >= 2,
    staleTime: 60_000,
  });
}

export function useNearbyPlace(client: WeatherlyClient, lat?: number, lon?: number) {
  return useQuery<PlaceSuggestion | null>({
    queryKey: queryKeys.places.nearby(lat ?? 0, lon ?? 0),
    // `enabled` gates the queryFn — by the time it runs, lat/lon are defined.
    // Use a guarded helper instead of non-null assertions to satisfy the lint rule.
    queryFn: () => {
      if (lat === undefined || lon === undefined) {
        return Promise.resolve(null);
      }
      return client.nearbyPlace(lat, lon);
    },
    enabled: lat !== undefined && lon !== undefined,
    staleTime: 5 * 60_000,
  });
}

export function useAiSummary(client: WeatherlyClient) {
  return useMutation({
    mutationFn: (args: { placeId: number; locale: string; audience?: 'general' | 'commute' | 'family' | 'outdoor' }) =>
      client.aiSummary(args),
  });
}

/** Climate normal for today at a point — drives the "today vs the last decade"
 *  card. Cached aggressively client-side: the value barely shifts within a day. */
export function useClimateNormal(client: WeatherlyClient, lat?: number, lon?: number) {
  return useQuery({
    queryKey: ['climate-normal', lat ?? 0, lon ?? 0],
    queryFn: () => {
      if (lat === undefined || lon === undefined) return Promise.resolve(null);
      return client.climateNormal(lat, lon);
    },
    enabled: lat !== undefined && lon !== undefined,
    staleTime: 6 * 60 * 60_000,
    gcTime: 24 * 60 * 60_000,
  });
}
