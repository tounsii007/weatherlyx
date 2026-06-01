/**
 * Single source of truth for TanStack Query keys. Avoids stringly-typed mistakes and
 * makes invalidation predictable: e.g. invalidate all `weather` queries on units change.
 */
export const queryKeys = {
  weather: (args: { placeId?: number; lat?: number; lon?: number; units?: string; locale?: string }) =>
    ['weather', args] as const,
  places: {
    search: (q: string, lang: string) => ['places', 'search', q, lang] as const,
    nearby: (lat: number, lon: number) => ['places', 'nearby', lat, lon] as const,
  },
  ai: {
    summary: (placeId: number, locale: string, audience: string) =>
      ['ai', 'summary', placeId, locale, audience] as const,
  },
  /** Authenticated profile + tier (`GET /v1/me`). */
  me: () => ['me'] as const,
} as const;
