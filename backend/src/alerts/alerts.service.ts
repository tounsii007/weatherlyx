import { Injectable, Logger } from '@nestjs/common';
import type { WeatherAlert } from '@weatherlyx/shared';
import { Redis } from 'ioredis';

import { RedisService } from '../cache/redis.service.js';
import { PgService } from '../db/pg.service.js';

interface AlertRow {
  id: string; source: string; severity: string; category: string;
  certainty: string; starts_at: Date; ends_at: Date | null;
  headline: string; body: string; areas: string[];
}

@Injectable()
export class AlertsService {
  private readonly log = new Logger(AlertsService.name);

  constructor(private readonly db: PgService, private readonly cache: RedisService) {}

  async byId(id: string): Promise<WeatherAlert | null> {
    const sql = this.db.query();
    const rows = await sql<AlertRow[]>`
      SELECT id, source, severity, category, certainty,
             starts_at, ends_at, headline, body, areas
        FROM alerts
       WHERE id::text = ${id}
       LIMIT 1
    `;
    const r = rows[0];
    return r ? this.rowToAlert(r) : null;
  }

  private rowToAlert(r: AlertRow): WeatherAlert {
    return {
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
    };
  }

  /**
   * Subscribe to the `alerts:new` Redis pub/sub channel (which `alerts-ingest`
   * already publishes to) and forward each new alert as an SSE event.
   *
   * `onAlert` is invoked with the **fully hydrated** WeatherAlert, or null
   * if the message references an unknown id. Returns a cleanup function the
   * controller must call when the client disconnects.
   */
  subscribeNew(onAlert: (alert: WeatherAlert | null) => void): () => void {
    // We create a dedicated subscriber connection — sharing the main client
    // would put it in subscribe mode and break other Redis ops.
    const sub: Redis = this.cache.raw().duplicate();
    sub.subscribe('alerts:new').catch((e) => this.log.warn(`SSE subscribe failed: ${e.message}`));
    sub.on('message', async (_channel, payload) => {
      try {
        const { id } = JSON.parse(payload) as { id: string };
        const alert = await this.byId(id);
        onAlert(alert);
      } catch (e) {
        this.log.warn(`SSE forward failed: ${(e as Error).message}`);
      }
    });
    return () => { void sub.quit().catch(() => {/* ignore */}); };
  }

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
    const out: WeatherAlert[] = rows.map((r) => this.rowToAlert(r));
    await this.cache.set(cacheKey, out, 60);
    return out;
  }
}
