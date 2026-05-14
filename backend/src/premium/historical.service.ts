import { Injectable, Logger } from '@nestjs/common';

import { PgService } from '../db/pg.service.js';
import { RedisService } from '../cache/redis.service.js';

export interface HistoricalDay {
  date: string;
  temperatureMin: number;
  temperatureMax: number;
  precipitationMm: number;
  windSpeedMax: number | null;
}

export interface HistoricalRange {
  source: 'open-meteo-archive' | 'cached';
  placeId?: number;
  lat: number;
  lon: number;
  from: string;
  to: string;
  days: HistoricalDay[];
  /** vs-climatology comparison summary, populated when window is at least 7 days. */
  climatology?: {
    temperatureMeanDelta: number;
    precipitationTotalDelta: number;
  };
}

/**
 * Historical weather endpoint — premium feature.
 *
 * Backed by Open-Meteo's free archive API (`archive-api.open-meteo.com`). The
 * archive covers 1940–today, which is enough for the "vs 30y average" cards
 * in the UI. Results are cached per (lat, lon, from, to) for 7 days because
 * archives are immutable.
 */
@Injectable()
export class HistoricalService {
  private readonly log = new Logger(HistoricalService.name);

  constructor(private readonly db: PgService, private readonly redis: RedisService) {}

  async range(lat: number, lon: number, from: string, to: string, placeId?: number): Promise<HistoricalRange> {
    const cacheKey = `hist:${lat.toFixed(3)}:${lon.toFixed(3)}:${from}:${to}`;
    const cached = await this.redis.get<HistoricalRange>(cacheKey);
    if (cached) return { ...cached, source: 'cached' };

    const sp = new URLSearchParams({
      latitude: String(lat),
      longitude: String(lon),
      start_date: from,
      end_date: to,
      daily: 'temperature_2m_min,temperature_2m_max,precipitation_sum,wind_speed_10m_max',
      timezone: 'UTC',
      wind_speed_unit: 'kmh',
    });
    const url = `https://archive-api.open-meteo.com/v1/archive?${sp}`;
    const r = await fetch(url, { signal: AbortSignal.timeout(8000) });
    if (!r.ok) throw new Error(`open-meteo archive ${r.status}`);
    const j = (await r.json()) as {
      daily: {
        time: string[];
        temperature_2m_min: number[];
        temperature_2m_max: number[];
        precipitation_sum: number[];
        wind_speed_10m_max: number[];
      };
    };

    const days: HistoricalDay[] = (j.daily.time ?? []).map((date, i) => ({
      date,
      temperatureMin: j.daily.temperature_2m_min[i] ?? 0,
      temperatureMax: j.daily.temperature_2m_max[i] ?? 0,
      precipitationMm: j.daily.precipitation_sum[i] ?? 0,
      windSpeedMax: j.daily.wind_speed_10m_max[i] ?? null,
    }));

    const out: HistoricalRange = {
      source: 'open-meteo-archive',
      lat,
      lon,
      from,
      to,
      days,
      // exactOptionalPropertyTypes: only spread optional keys when defined.
      ...(placeId !== undefined ? { placeId } : {}),
    };

    if (days.length >= 7) {
      const climatology = await this.compareWithClimatology(lat, lon, days);
      if (climatology) out.climatology = climatology;
    }

    // Archives are immutable → 7-day cache is safe.
    await this.redis.set(cacheKey, out, 7 * 86_400);
    // Persist a compact row for analytics + offline access in mobile.
    if (placeId && days.length > 0) await this.persist(placeId, days);
    return out;
  }

  /**
   * Compare the requested window to the 30-year climatology window for the same
   * lat/lon and the same calendar dates. We pull the 1991–2020 average and
   * derive a simple mean-temperature delta and precipitation-total delta.
   */
  private async compareWithClimatology(lat: number, lon: number, current: HistoricalDay[]): Promise<HistoricalRange['climatology']> {
    const startMonthDay = current[0]!.date.slice(5);
    const endMonthDay = current[current.length - 1]!.date.slice(5);
    const cacheKey = `clim:${lat.toFixed(2)}:${lon.toFixed(2)}:${startMonthDay}:${endMonthDay}`;
    type ClimaSummary = { meanTemp: number; precip: number };
    const cached = await this.redis.get<ClimaSummary>(cacheKey);
    let summary = cached;
    if (!summary) {
      // Sample the 30-year baseline window 1991-2020 against the same calendar slot.
      const samples: Array<{ meanT: number; precip: number }> = [];
      for (let y = 1991; y <= 2020; y++) {
        const from = `${y}-${startMonthDay}`;
        const to = `${y}-${endMonthDay}`;
        try {
          const sp = new URLSearchParams({
            latitude: String(lat),
            longitude: String(lon),
            start_date: from,
            end_date: to,
            daily: 'temperature_2m_mean,precipitation_sum',
            timezone: 'UTC',
          });
          const r = await fetch(`https://archive-api.open-meteo.com/v1/archive?${sp}`, { signal: AbortSignal.timeout(6000) });
          if (!r.ok) continue;
          const j = (await r.json()) as { daily: { temperature_2m_mean: number[]; precipitation_sum: number[] } };
          const meanT = avg(j.daily.temperature_2m_mean ?? []);
          const precip = sum(j.daily.precipitation_sum ?? []);
          if (Number.isFinite(meanT)) samples.push({ meanT, precip });
        } catch (e) {
          this.log.debug(`climatology sample ${y} failed: ${(e as Error).message}`);
        }
      }
      if (samples.length === 0) return undefined;
      summary = {
        meanTemp: avg(samples.map((s) => s.meanT)),
        precip: avg(samples.map((s) => s.precip)),
      };
      // Climatology is stable; cache for 30 days.
      await this.redis.set(cacheKey, summary, 30 * 86_400);
    }

    const currentMeanTemp = avg(current.map((d) => (d.temperatureMin + d.temperatureMax) / 2));
    const currentPrecip = sum(current.map((d) => d.precipitationMm));
    return {
      temperatureMeanDelta: Math.round((currentMeanTemp - summary.meanTemp) * 10) / 10,
      precipitationTotalDelta: Math.round((currentPrecip - summary.precip) * 10) / 10,
    };
  }

  private async persist(placeId: number, days: HistoricalDay[]): Promise<void> {
    const sql = this.db.query();
    for (const d of days) {
      // `payload` is JSONB — serialize manually + cast so this works regardless
      // of which version of the postgres driver is in tree.
      const payload = JSON.stringify(d);
      await sql`
        INSERT INTO weather_history (place_id, observed_at, provider, payload)
        VALUES (${placeId}, ${`${d.date}T00:00:00Z`}, 'open-meteo-archive', ${payload}::jsonb)
        ON CONFLICT DO NOTHING
      `;
    }
  }
}

function avg(xs: number[]): number {
  if (xs.length === 0) return Number.NaN;
  return xs.reduce((a, b) => a + b, 0) / xs.length;
}
function sum(xs: number[]): number {
  return xs.reduce((a, b) => a + b, 0);
}
