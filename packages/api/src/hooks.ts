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
  return useQuery<WeatherResponse>({
    queryKey: queryKeys.weather({ placeId, lat, lon }),
    queryFn: () => client.getWeather({ placeId, lat, lon }),
    enabled: enabled && (placeId !== undefined || (lat !== undefined && lon !== undefined)),
    staleTime: 5 * 60_000,
    gcTime: 30 * 60_000,
    refetchOnWindowFocus: 'always',
    ...opts,
  });
}

export function usePlaceSearch(client: WeatherlyClient, q: string, lang: string) {
  return useQuery<PlaceSuggestion[]>({
    queryKey: queryKeys.places.search(q, lang),
    queryFn: () => client.searchPlaces(q, { lang }),
    enabled: q.trim().length >= 2,
    staleTime: 60_000,
  });
}

export function useNearbyPlace(client: WeatherlyClient, lat?: number, lon?: number) {
  return useQuery<PlaceSuggestion | null>({
    queryKey: queryKeys.places.nearby(lat ?? 0, lon ?? 0),
    queryFn: () => client.nearbyPlace(lat!, lon!),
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
