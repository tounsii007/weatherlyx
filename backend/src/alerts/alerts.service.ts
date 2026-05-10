import { Injectable } from '@nestjs/common';
import type { WeatherAlert } from '@weatherlyx/shared';

import { PgService } from '../db/pg.service.js';
import { RedisService } from '../cache/redis.service.js';

interface AlertRow {
  id: string; source: string; severity: string; category: string;
  certainty: string; starts_at: Date; ends_at: Date | null;
  headline: string; body: string; areas: string[];
}

@Injectable()
export class AlertsService {
  constructor(private readonly db: PgService, private readonly cache: RedisService) {}

  async forPoint(lat: number, lon: number): Promise<WeatherAlert[]> {
    const cacheKey = `alerts:p:${lat.toFixed(2)}:${lon.toFixed(2)}`;
    const cached = await this.cache.get<WeatherAlert[]>(cacheKey);
    if (cached) return cached;

    const sql = this.db.query();
    const rows = await sql<AlertRow[]>`
      SELECT id, source, severity, category, certainty,
             starts_at, ends_at, headline, body, areas
        FROM alerts
       WHERE ST_Intersects(geom, ST_SetSRID(ST_MakePoint(${lon}, ${lat}),4326)::geography)
         AND now() BETWEEN starts_at AND COALESCE(ends_at, now() + interval '1 day')
       ORDER BY severity DESC, starts_at ASC
       LIMIT 20
    `;
    const out: WeatherAlert[] = rows.map((r) => ({
      id: r.id,
      source: r.source,
      severity: r.severity as WeatherAlert['severity'],
      category: r.category as WeatherAlert['category'],
      certainty: r.certainty as WeatherAlert['certainty'],
      startsAt: r.starts_at.toISOString(),
      endsAt: r.ends_at?.toISOString() ?? null,
      headline: r.headline,
      body: r.body,
      areas: r.areas ?? [],
    }));
    await this.cache.set(cacheKey, out, 60);
    return out;
  }
}
