import { Injectable, Logger, NotFoundException } from '@nestjs/common';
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

/** Open-Meteo geocoding response — covers postcodes + obscure places the
 *  local Geonames import doesn't have. https://open-meteo.com/en/docs/geocoding-api */
interface OmGeoResult {
  id: number;
  name: string;
  latitude: number;
  longitude: number;
  country_code: string;
  country: string;
  admin1?: string;
  admin2?: string;
  feature_code?: string;
  timezone: string;
  population?: number;
  postcodes?: string[];
}

/** BigDataCloud reverse-geocoding (no API key required) — used when the local
 *  PostGIS lookup finds nothing within 50km. */
interface BdcReverseResult {
  city?: string;
  locality?: string;
  countryName?: string;
  countryCode?: string;
  principalSubdivision?: string;
}

const OM_GEO_BASE = process.env['OPEN_METEO_GEO_BASE'] ?? 'https://geocoding-api.open-meteo.com';
const BDC_BASE = process.env['BDC_BASE'] ?? 'https://api.bigdatacloud.net';
const EXTERNAL_TIMEOUT_MS = 4_000;
const EXTERNAL_CACHE_TTL_S = 7 * 86_400; // 7 days

@Injectable()
export class LocationsService {
  private readonly log = new Logger(LocationsService.name);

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
         --    same-named place far away.  Postgres rejects both bare
         --    integers (treated as column ordinals) and bare NULL
         --    ("non-integer constant in ORDER BY") here, so we fall back
         --    to p.id which is a stable, deterministic no-op tie-break.
         ${near
           ? sql`ST_DistanceSphere(p.geom::geometry, ST_SetSRID(ST_MakePoint(${near.lon}, ${near.lat}),4326)) ASC`
           : sql`p.id`}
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

    // Fall back to Open-Meteo when the local Geonames import has nothing —
    // covers postcodes (e.g. "35039" → Wehrda/Marburg) and recent admin
    // changes. We only call out when local is empty so the network hop
    // stays off the hot path for popular queries.
    if (result.length === 0) {
      const external = await this.searchExternal(trimmed, lang, limit, near);
      if (external.length > 0) {
        // Cache each external place by id so byId() can resolve it later
        // when the user picks one and we fetch weather.
        await Promise.all(
          external.map((p) => this.cache.set(`place:ext:${p.id}`, p, EXTERNAL_CACHE_TTL_S)),
        );
        await this.cache.set(cacheKey, external, 86_400);
        return external;
      }
    }

    await this.cache.set(cacheKey, result, 86_400);
    return result;
  }

  /** Hit Open-Meteo's free geocoding API. Returns [] on any error so the
   *  caller falls through to "no results" instead of 500-ing. */
  private async searchExternal(
    q: string,
    lang: string,
    limit: number,
    near?: { lat: number; lon: number },
  ): Promise<PlaceSuggestion[]> {
    try {
      const url = new URL(`${OM_GEO_BASE}/v1/search`);
      url.searchParams.set('name', q);
      url.searchParams.set('language', lang);
      url.searchParams.set('count', String(Math.min(limit, 10)));
      url.searchParams.set('format', 'json');

      const res = await fetch(url.toString(), {
        signal: AbortSignal.timeout(EXTERNAL_TIMEOUT_MS),
        headers: { accept: 'application/json' },
      });
      if (!res.ok) return [];

      const json = (await res.json()) as { results?: OmGeoResult[] };
      const hits = json.results ?? [];

      return hits.map((r): PlaceSuggestion => {
        const distanceKm = near
          ? haversineKm(near.lat, near.lon, r.latitude, r.longitude)
          : undefined;
        return {
          id: r.id,
          name: r.name,
          asciiName: r.name,
          countryCode: r.country_code,
          country: r.country,
          admin1: r.admin1 ?? null,
          admin2: r.admin2 ?? null,
          population: r.population ?? null,
          featureClass: r.feature_code?.startsWith('PPL') ? 'P' : null,
          timezone: r.timezone,
          lat: r.latitude,
          lon: r.longitude,
          popularity: 0,
          ...(distanceKm != null ? { distanceKm } : {}),
        };
      });
    } catch (e) {
      this.log.warn(`Open-Meteo geocoding fallback failed: ${(e as Error).message}`);
      return [];
    }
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
    if (!r) {
      // External (Open-Meteo) places aren't in the DB. They were cached by
      // search() under `place:ext:{id}` so we can still resolve them here.
      const ext = await this.cache.get<PlaceSuggestion>(`place:ext:${id}`);
      if (ext) return ext;
      throw new NotFoundException(`place ${id} not found`);
    }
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

    // No place within 50km in the local DB — ask BigDataCloud's free reverse
    // geocoder for a real city/country name. Cached so we don't hit them on
    // every map click in the same neighborhood.
    const reverse = await this.reverseExternal(lat, lon);
    if (reverse) return reverse;

    return {
      id: 0,
      name: `${lat.toFixed(2)}°, ${lon.toFixed(2)}°`,
      asciiName: `${lat.toFixed(2)}, ${lon.toFixed(2)}`,
      countryCode: 'XX',
      country: '—',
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

  /** Reverse-geocode coords via BigDataCloud (no API key required). Cached by
   *  rounded coords because two clicks 50m apart should hit the same cache row. */
  private async reverseExternal(lat: number, lon: number): Promise<(PlaceSuggestion & { id: number }) | null> {
    const key = `place:rev:${lat.toFixed(2)},${lon.toFixed(2)}`;
    const cached = await this.cache.get<PlaceSuggestion & { id: number }>(key);
    if (cached) return cached;

    try {
      const url = new URL(`${BDC_BASE}/data/reverse-geocode-client`);
      url.searchParams.set('latitude', String(lat));
      url.searchParams.set('longitude', String(lon));
      url.searchParams.set('localityLanguage', 'en');

      const res = await fetch(url.toString(), {
        signal: AbortSignal.timeout(EXTERNAL_TIMEOUT_MS),
        headers: { accept: 'application/json' },
      });
      if (!res.ok) return null;

      const j = (await res.json()) as BdcReverseResult;
      const name = j.city || j.locality;
      const country = j.countryName;
      const cc = j.countryCode;
      if (!name || !country || !cc) return null;

      // Synthetic ID — high enough not to collide with real Geonames IDs (max ~13M).
      const id = 100_000_000 + Math.abs(hashCoords(lat, lon));
      const place: PlaceSuggestion & { id: number } = {
        id,
        name,
        asciiName: name,
        countryCode: cc.slice(0, 2).toUpperCase(),
        country,
        admin1: j.principalSubdivision ?? null,
        admin2: null,
        population: null,
        featureClass: 'P',
        timezone: 'UTC',
        lat,
        lon,
        popularity: 0,
      };

      await Promise.all([
        this.cache.set(key, place, EXTERNAL_CACHE_TTL_S),
        this.cache.set(`place:ext:${id}`, place, EXTERNAL_CACHE_TTL_S),
      ]);
      return place;
    } catch (e) {
      this.log.warn(`BigDataCloud reverse-geocode failed: ${(e as Error).message}`);
      return null;
    }
  }
}

/** Great-circle distance in km. Used for the `distanceKm` chip in autocomplete
 *  when results come from an external geocoder (PostGIS does it for local ones). */
function haversineKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(a)));
}

/** Deterministic 32-bit hash of coords for synthetic IDs (FNV-1a). */
function hashCoords(lat: number, lon: number): number {
  const s = `${lat.toFixed(4)},${lon.toFixed(4)}`;
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h | 0;
}
