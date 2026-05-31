import { Injectable, Logger } from '@nestjs/common';
import {
  CACHE_TTL,
  DEFAULT_UNITS_METRIC,
  type Units,
  type WeatherConditionCode,
  type WeatherResponse,
} from '@weatherlyx/shared';

import { AlertsService } from '../alerts/alerts.service.js';
import { RedisService } from '../cache/redis.service.js';
import { LocationsService } from '../locations/locations.service.js';
import { ProviderRouterService } from '../providers/provider-router.service.js';

import type { WeatherQueryDto } from './dto/weather-query.dto.js';

@Injectable()
export class WeatherService {
  private readonly log = new Logger(WeatherService.name);

  /**
   * Per-process in-flight map: when N concurrent requests for the same place
   * hit a cold Redis cache, only the first fires the provider chain. The rest
   * piggyback on the same Promise. Cleared on settle.
   *
   * Why not push the dedup into Redis: a process-local map saves the round
   * trip + serialization for siblings hitting the same pod. The Redis cache
   * still covers the multi-pod case once the first one finishes.
   */
  private readonly inflight = new Map<string, Promise<WeatherResponse>>();

  constructor(
    private readonly router: ProviderRouterService,
    private readonly locations: LocationsService,
    private readonly cache: RedisService,
    private readonly alerts: AlertsService,
  ) {}

  async getWeather(q: WeatherQueryDto): Promise<WeatherResponse> {
    const place = q.placeId
      ? await this.locations.byId(q.placeId)
      : await this.locations.nearestOrSynthetic(q.lat!, q.lon!);

    const units: Units = { ...DEFAULT_UNITS_METRIC, ...(q.units ?? {}) };
    const locale = (q.lang ?? 'en').slice(0, 5);
    const ensemble = q.ensemble === true;

    const r3 = (n: number) => Math.round(n * 1000) / 1000;
    const cacheKey = `wx:${r3(place.lat)}:${r3(place.lon)}:${units.temperature}:${units.wind}:${locale}:${ensemble ? 'ens' : 'one'}`;

    const cached = await this.cache.get<WeatherResponse>(cacheKey);
    if (cached) {
      cached.meta.ageSeconds = Math.max(
        0,
        Math.floor((Date.now() - new Date(cached.current.observedAt).getTime()) / 1000),
      );
      return cached;
    }

    // Dedup: if a sibling request is already fetching this key, await its
    // result instead of firing a parallel provider chain. Saves both money
    // (provider quotas) and breaker headroom (5 errors in 60s opens it).
    const existing = this.inflight.get(cacheKey);
    if (existing) return existing;

    const promise = this.doFetch({
      place, units, locale, ensemble, cacheKey,
    }).finally(() => {
      this.inflight.delete(cacheKey);
    });
    this.inflight.set(cacheKey, promise);
    return promise;
  }

  /** The actual fetch path — only called by the first request for a cache key. */
  private async doFetch(args: {
    place: Awaited<ReturnType<LocationsService['nearestOrSynthetic']>>;
    units: Units;
    locale: string;
    ensemble: boolean;
    cacheKey: string;
  }): Promise<WeatherResponse> {
    const { place, units, locale, ensemble, cacheKey } = args;

    const fetcher = ensemble
      ? this.router.fetchEnsemble.bind(this.router)
      : this.router.fetchWeather.bind(this.router);

    const query = {
      lat: place.lat,
      lon: place.lon,
      countryCode: place.countryCode,
      hours: 48,
      // Always fetch the full 14-day horizon (free on Open-Meteo). Clients show
      // 7 by default and reveal the rest on demand — one cache entry serves both
      // so a "14-day" toggle never triggers a second round trip.
      days: 14,
    };

    // Fan-out: weather is required; air quality + alerts are bonus.  The
    // alerts lookup hits a local Postgres row, so it's microseconds — no
    // budget needed.  Air quality goes through the provider router with its
    // own 2.5s budget.  Failures on the bonus calls swallow to null/[] so
    // the weather still ships.
    const [weatherResult, airQuality, alerts] = await Promise.all([
      fetcher(query),
      this.router.fetchAirQuality(query).catch(() => null),
      this.alerts.forPoint(place.lat, place.lon).catch(() => [] as WeatherResponse['alerts']),
    ]);
    const { data, chain, source } = weatherResult;

    const out: WeatherResponse = {
      units,
      locale,
      place: {
        id: place.id,
        name: place.name,
        country: place.country,
        countryCode: place.countryCode,
        admin1: place.admin1,
        timezone: place.timezone,
        lat: place.lat,
        lon: place.lon,
      },
      current: data.current,
      hourly: data.hourly,
      daily: data.daily,
      minutely: data.minutely ?? null,
      airQuality,
      alerts,
      meta: { source, ageSeconds: 0, stale: false, fallbackChain: chain },
    };

    // Tier the cache TTL by how fast conditions are changing.  A thunderstorm
    // moving through wants frequent refreshes (2 min); a stable clear-sky
    // afternoon can live in cache for 10 min without misleading anyone.
    const ttl = ttlForCondition(out.current.condition);
    await this.cache.set(cacheKey, out, ttl);

    // Bump the place's popularity counter so /v1/places/trending and the
    // place-suggestion ranker float real-world-popular cities up. Fire-
    // and-forget — never block the weather response on bookkeeping.
    if (place.id) {
      void this.locations.trackView(place.id).catch(() => {/* ignore */});
    }
    return out;
  }
}

/**
 * How long to cache a weather response, in seconds. Buckets reflect how
 * quickly the displayed values can become misleading: a fast-moving
 * thunderstorm shifts in minutes; a stable high-pressure dome over the city
 * looks the same for hours.
 *
 * Numbers stay well under the provider's natural update cadence so we never
 * pin truly stale data — Open-Meteo refreshes hourly, so the cap is 10 min.
 */
function ttlForCondition(code: WeatherConditionCode): number {
  const volatile: ReadonlyArray<WeatherConditionCode> = [
    'thunderstorm', 'thunderstorm-rain', 'hail',
    'tornado', 'hurricane', 'heavy-rain', 'heavy-snow',
  ];
  if (volatile.includes(code)) return 2 * 60;

  const active: ReadonlyArray<WeatherConditionCode> = [
    'rain', 'drizzle', 'snow', 'sleet', 'wind', 'dust', 'haze', 'fog',
  ];
  if (active.includes(code)) return CACHE_TTL.current; // 5 min default

  // Stable / fair-weather codes — extend the cache life.
  return 10 * 60;
}
