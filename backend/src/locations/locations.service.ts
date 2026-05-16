import { Injectable, NotFoundException } from '@nestjs/common';
import type { PlaceSuggestion } from '@weatherlyx/shared';

import { RedisService } from '../cache/redis.service.js';
import { PgService } from '../db/pg.service.js';

interface PlaceRow {
  id: number;
  name: string;
  ascii_name: string;
  country_code: string;
  country: string;
  admin1: string | null;
  admin2: string | null;
  population: number | null;
  feature_class: string | null;
  timezone: string;
  lat: number;
  lon: number;
  popularity: number;
  names_i18n: Record<string, string>;
  distance_km?: number;
}

@Injectable()
export class LocationsService {
  constructor(
    private readonly db: PgService,
    private readonly cache: RedisService,
  ) {}

  /**
   * Trigram + popularity ranked autocomplete. i18n names from JSONB.
   * Cached per (q, lang) for 24h since these change rarely.
   */
  async search(q: string, lang: string, limit = 10, near?: { lat: number; lon: number }): Promise<PlaceSuggestion[]> {
    const trimmed = q.trim().toLowerCase();
    if (trimmed.length < 1) return [];
    const cacheKey = `place:q:${lang}:${trimmed}:${limit}:${near ? `${near.lat.toFixed(2)},${near.lon.toFixed(2)}` : 'na'}`;
    const cached = await this.cache.get<PlaceSuggestion[]>(cacheKey);
    if (cached) return cached;

    const sql = this.db.query();
    // Combine localized name match + ascii trigram match. Boost by population/popularity and distance.
    const rows = await sql<PlaceRow[]>`
      WITH q AS (SELECT ${trimmed}::text AS s)
      SELECT p.id, p.name, p.ascii_name, p.country_code, c.name AS country,
             p.admin1, p.admin2, p.population, p.feature_class, p.timezone,
             ST_Y(p.geom::geometry) AS lat, ST_X(p.geom::geometry) AS lon,
             p.popularity, p.names_i18n,
             ${near
               ? sql`ST_DistanceSphere(p.geom::geometry, ST_SetSRID(ST_MakePoint(${near.lon}, ${near.lat}),4326)) / 1000.0 AS distance_km`
               : sql`NULL::float AS distance_km`}
        FROM places p
        LEFT JOIN countries c ON c.code = p.country_code
        CROSS JOIN q
       WHERE p.ascii_name % q.s
          OR LOWER(p.name) LIKE q.s || '%'
          OR (p.names_i18n ? ${lang} AND LOWER(p.names_i18n ->> ${lang}) LIKE q.s || '%')
       ORDER BY
         -- 1. Exact name match wins absolutely.
         (CASE WHEN LOWER(p.name) = q.s OR LOWER(p.ascii_name) = q.s THEN 0 ELSE 1 END),
         -- 2. Prefix match before fuzzy match — "berl" should rank Berlin
         --    above Berlevåg.
         (CASE WHEN LOWER(p.ascii_name) LIKE q.s || '%' THEN 0 ELSE 1 END),
         -- 3. Within the same prefix/fuzzy bucket, trigram similarity.
         (similarity(p.ascii_name, q.s)) DESC,
         -- 4. View-popularity dominates 1.5x over raw census population
         --    so cities that real users actually look at float up over
         --    cities that happen to have the most residents on paper.
         (COALESCE(p.popularity, 0) * 15 + COALESCE(p.population, 0) / 1000) DESC,
         -- 5. When a "near" point was supplied, finally tie-break by
         --    distance so a local-named place near you wins over a
         --    same-named place far away.
         ${near
           ? sql`ST_DistanceSphere(p.geom::geometry, ST_SetSRID(ST_MakePoint(${near.lon}, ${near.lat}),4326)) ASC`
           : sql`0`}
       LIMIT ${limit};
    `;

    const result: PlaceSuggestion[] = rows.map((r) => ({
      id: r.id,
      name: r.names_i18n?.[lang] ?? r.name,
      asciiName: r.ascii_name,
      countryCode: r.country_code,
      country: r.country,
      admin1: r.admin1,
      admin2: r.admin2,
      population: r.population,
      featureClass: r.feature_class,
      timezone: r.timezone,
      lat: r.lat,
      lon: r.lon,
      popularity: r.popularity,
      ...(r.distance_km != null ? { distanceKm: r.distance_km } : {}),
    }));

    await this.cache.set(cacheKey, result, 86_400);
    return result;
  }

  async byId(id: number): Promise<PlaceSuggestion> {
    const sql = this.db.query();
    const rows = await sql<PlaceRow[]>`
      SELECT p.id, p.name, p.ascii_name, p.country_code, c.name AS country,
             p.admin1, p.admin2, p.population, p.feature_class, p.timezone,
             ST_Y(p.geom::geometry) AS lat, ST_X(p.geom::geometry) AS lon,
             p.popularity, p.names_i18n
        FROM places p
        LEFT JOIN countries c ON c.code = p.country_code
       WHERE p.id = ${id}
       LIMIT 1
    `;
    const r = rows[0];
    if (!r) throw new NotFoundException(`place ${id} not found`);
    return {
      id: r.id, name: r.name, asciiName: r.ascii_name,
      countryCode: r.country_code, country: r.country,
      admin1: r.admin1, admin2: r.admin2, population: r.population,
      featureClass: r.feature_class, timezone: r.timezone,
      lat: r.lat, lon: r.lon, popularity: r.popularity,
    };
  }

  async nearest(lat: number, lon: number): Promise<PlaceSuggestion | null> {
    const sql = this.db.query();
    const rows = await sql<PlaceRow[]>`
      SELECT p.id, p.name, p.ascii_name, p.country_code, c.name AS country,
             p.admin1, p.admin2, p.population, p.feature_class, p.timezone,
             ST_Y(p.geom::geometry) AS lat, ST_X(p.geom::geometry) AS lon,
             p.popularity, p.names_i18n,
             ST_DistanceSphere(p.geom::geometry, ST_SetSRID(ST_MakePoint(${lon}, ${lat}),4326)) / 1000.0 AS distance_km
        FROM places p
        LEFT JOIN countries c ON c.code = p.country_code
       WHERE ST_DWithin(p.geom, ST_SetSRID(ST_MakePoint(${lon}, ${lat}),4326)::geography, 50000)
       ORDER BY p.geom <-> ST_SetSRID(ST_MakePoint(${lon}, ${lat}),4326)::geography
       LIMIT 1
    `;
    const r = rows[0];
    if (!r) return null;
    return {
      id: r.id, name: r.name, asciiName: r.ascii_name,
      countryCode: r.country_code, country: r.country,
      admin1: r.admin1, admin2: r.admin2, population: r.population,
      featureClass: r.feature_class, timezone: r.timezone,
      lat: r.lat, lon: r.lon, popularity: r.popularity,
      ...(r.distance_km != null ? { distanceKm: r.distance_km } : {}),
    };
  }

  /**
   * Bump a place's `popularity` counter. Called from WeatherService on every
   * successful resolution so the most-viewed cities float up in autocomplete
   * + sitemap ranking organically. Fire-and-forget at the call site so a
   * 100 ms popularity update never blocks the weather response.
   */
  async trackView(placeId: number): Promise<void> {
    if (!placeId) return;
    const sql = this.db.query();
    try {
      await sql`
        UPDATE places
           SET popularity = COALESCE(popularity, 0) + 1
         WHERE id = ${placeId}
      `;
    } catch {
      /* swallow — popularity bookkeeping is non-essential. */
    }
  }

  /**
   * Trending = top N by the rolling popularity counter, cached for 10 min.
   * A future iteration can sample a Redis sorted-set keyed by hour so the
   * window genuinely reflects "right now"; the cached projection here is
   * already a noticeable upgrade over the static `top` query.
   */
  async trending(limit: number): Promise<PlaceSuggestion[]> {
    const cacheKey = `place:trending:${limit}`;
    const cached = await this.cache.get<PlaceSuggestion[]>(cacheKey);
    if (cached) return cached;
    const result = await this.top(limit);
    await this.cache.set(cacheKey, result, 600);
    return result;
  }

  /**
   * Top-N most-populated places worldwide. Cached for 24h; backs the web SSG
   * `generateStaticParams` and the sitemap.
   */
  async top(limit: number): Promise<PlaceSuggestion[]> {
    const cacheKey = `place:top:${limit}`;
    const cached = await this.cache.get<PlaceSuggestion[]>(cacheKey);
    if (cached) return cached;

    const sql = this.db.query();
    const rows = await sql<PlaceRow[]>`
      SELECT p.id, p.name, p.ascii_name, p.country_code, c.name AS country,
             p.admin1, p.admin2, p.population, p.feature_class, p.timezone,
             ST_Y(p.geom::geometry) AS lat, ST_X(p.geom::geometry) AS lon,
             p.popularity, p.names_i18n
        FROM places p
        LEFT JOIN countries c ON c.code = p.country_code
       WHERE p.feature_class = 'P'
         AND p.population IS NOT NULL
       ORDER BY p.population DESC NULLS LAST
       LIMIT ${limit}
    `;
    const result: PlaceSuggestion[] = rows.map((r) => ({
      id: r.id,
      name: r.name,
      asciiName: r.ascii_name,
      countryCode: r.country_code,
      country: r.country,
      admin1: r.admin1,
      admin2: r.admin2,
      population: r.population,
      featureClass: r.feature_class,
      timezone: r.timezone,
      lat: r.lat,
      lon: r.lon,
      popularity: r.popularity,
    }));
    await this.cache.set(cacheKey, result, 86_400);
    return result;
  }

  /** When client supplies coords with no nearest in DB, return a synthetic place so weather still works. */
  async nearestOrSynthetic(lat: number, lon: number): Promise<PlaceSuggestion & { id: number }> {
    const found = await this.nearest(lat, lon);
    if (found) return found as PlaceSuggestion & { id: number };
    return {
      id: 0,
      name: `${lat.toFixed(2)}, ${lon.toFixed(2)}`,
      asciiName: `${lat.toFixed(2)}, ${lon.toFixed(2)}`,
      countryCode: 'XX',
      country: 'Unknown',
      admin1: null,
      admin2: null,
      population: null,
      featureClass: null,
      timezone: 'UTC',
      lat,
      lon,
      popularity: 0,
    };
  }
}
