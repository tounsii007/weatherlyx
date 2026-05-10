import { Injectable, Logger } from '@nestjs/common';
import {
  CACHE_TTL,
  DEFAULT_UNITS_METRIC,
  type Units,
  type WeatherResponse,
} from '@weatherlyx/shared';

import { ProviderRouterService } from '../providers/provider-router.service.js';
import { LocationsService } from '../locations/locations.service.js';
import { RedisService } from '../cache/redis.service.js';

import type { WeatherQueryDto } from './dto/weather-query.dto.js';

@Injectable()
export class WeatherService {
  private readonly log = new Logger(WeatherService.name);

  constructor(
    private readonly router: ProviderRouterService,
    private readonly locations: LocationsService,
    private readonly cache: RedisService,
  ) {}

  async getWeather(q: WeatherQueryDto): Promise<WeatherResponse> {
    // 1. resolve place
    const place = q.placeId
      ? await this.locations.byId(q.placeId)
      : await this.locations.nearestOrSynthetic(q.lat!, q.lon!);

    const units: Units = {
      ...DEFAULT_UNITS_METRIC,
      ...(q['units.temperature'] ? { temperature: q['units.temperature'] } : {}),
      ...(q['units.wind']        ? { wind:        q['units.wind']        } : {}),
      ...(q['units.precipitation'] ? { precipitation: q['units.precipitation'] } : {}),
      ...(q['units.pressure']    ? { pressure:    q['units.pressure']    } : {}),
      ...(q['units.distance']    ? { distance:    q['units.distance']    } : {}),
    };
    const locale = (q.lang ?? 'en').slice(0, 5);

    // 2. cache key — coords rounded to 3 decimals for hit rate (≈110m)
    const r3 = (n: number) => Math.round(n * 1000) / 1000;
    const cacheKey = `wx:${r3(place.lat)}:${r3(place.lon)}:${units.temperature}:${units.wind}:${locale}`;

    const cached = await this.cache.get<WeatherResponse>(cacheKey);
    if (cached) {
      cached.meta.ageSeconds = Math.max(0, Math.floor((Date.now() - new Date(cached.current.observedAt).getTime()) / 1000));
      return cached;
    }

    // 3. provider call
    const { data, chain, source } = await this.router.fetchWeather({
      lat: place.lat,
      lon: place.lon,
      countryCode: place.countryCode,
      hours: 48,
      days: 7,
    });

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
      meta: { source, ageSeconds: 0, stale: false, fallbackChain: chain },
    };

    await this.cache.set(cacheKey, out, CACHE_TTL.current);
    return out;
  }
}
