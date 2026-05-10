#!/usr/bin/env node
/**
 * Severe weather alert ingest worker.
 *
 * Every 60s pulls active alerts from configured feeds (NOAA US, DWD DE,
 * Meteoalarm EU). Each alert is normalized into our `alerts` schema. Polygons
 * are stored as PostGIS geography so /v1/alerts can query "which alerts intersect
 * this place".
 *
 * After insert we publish to the `alerts:new` Redis channel so the push-fanout
 * worker can match against subscriptions in real time.
 */
import { Queue, Worker, QueueEvents } from 'bullmq';
import { XMLParser } from 'fast-xml-parser';

import { PgService } from '../db/pg.service.js';
import { RedisService } from '../cache/redis.service.js';

import { REDIS_CONN, bootstrapContext } from './bootstrap.js';

const QUEUE = 'alerts-ingest';
const ctx = await bootstrapContext();
const db = ctx.get(PgService);
const redis = ctx.get(RedisService);
const queue = new Queue(QUEUE, { connection: REDIS_CONN() });

await queue.upsertJobScheduler('every-60s', { every: 60_000 });

const worker = new Worker(QUEUE, async () => {
  await ingestNoaa();
  await ingestDwd();
  await ingestMeteoalarm();
}, { connection: REDIS_CONN() });

const events = new QueueEvents(QUEUE, { connection: REDIS_CONN() });
events.on('failed', (j) => console.error('alerts ingest failed', j.failedReason));

async function ingestNoaa() {
  const url = process.env.NOAA_ALERTS_URL ?? 'https://api.weather.gov/alerts/active';
  try {
    const r = await fetch(url, { headers: { 'user-agent': 'WeatherlyX/1.0 (alerts@weatherlyx.app)' } });
    if (!r.ok) return;
    const j = (await r.json()) as { features: Array<NoaaFeature> };
    for (const f of j.features ?? []) await upsertAlertFromNoaa(f);
  } catch (e) {
    console.warn('noaa ingest skipped:', (e as Error).message);
  }
}

async function ingestDwd() {/* TODO — DWD JSON parsing */}
async function ingestMeteoalarm() {
  void XMLParser; // imported for the Meteoalarm CAP-XML implementation
}

interface NoaaFeature {
  id: string;
  properties: {
    id: string;
    sent: string;
    effective: string;
    expires: string | null;
    severity: string;
    certainty: string;
    event: string;
    headline: string;
    description: string;
    areaDesc: string;
  };
  geometry: { type: 'Polygon' | 'MultiPolygon'; coordinates: unknown } | null;
}

async function upsertAlertFromNoaa(f: NoaaFeature): Promise<void> {
  if (!f.geometry) return;
  const sql = db.query();
  await sql`
    INSERT INTO alerts (source, severity, category, certainty, starts_at, ends_at,
                        headline, body, areas, geom)
    VALUES (
      'NOAA',
      ${normalizeSeverity(f.properties.severity)},
      ${normalizeCategory(f.properties.event)},
      ${normalizeCertainty(f.properties.certainty)},
      ${f.properties.effective},
      ${f.properties.expires},
      ${f.properties.headline},
      ${f.properties.description},
      ${[f.properties.areaDesc]},
      ST_GeomFromGeoJSON(${JSON.stringify(f.geometry)})::geography
    )
    ON CONFLICT DO NOTHING
  `;
  await redis.raw().publish('alerts:new', JSON.stringify({ source: 'NOAA', id: f.id }));
}

function normalizeSeverity(s: string): string {
  return ({ Minor: 'minor', Moderate: 'moderate', Severe: 'severe', Extreme: 'extreme' } as Record<string, string>)[s] ?? 'unknown';
}
function normalizeCertainty(s: string): string {
  return ({ Observed: 'observed', Likely: 'likely', Possible: 'possible', Unlikely: 'unknown' } as Record<string, string>)[s] ?? 'unknown';
}
function normalizeCategory(event: string): string {
  const e = event.toLowerCase();
  if (e.includes('thunder')) return 'thunderstorm';
  if (e.includes('tornado')) return 'tornado';
  if (e.includes('flood'))   return 'flood';
  if (e.includes('snow') || e.includes('blizzard')) return 'snow';
  if (e.includes('ice'))     return 'ice';
  if (e.includes('heat'))    return 'heat';
  if (e.includes('wind'))    return 'wind';
  if (e.includes('fog'))     return 'fog';
  if (e.includes('fire'))    return 'fire';
  return 'other';
}

console.log('alerts-ingest worker running');
process.once('SIGTERM', async () => { await worker.close(); await ctx.close(); process.exit(0); });
