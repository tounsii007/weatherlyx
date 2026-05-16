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

import { RedisService } from '../cache/redis.service.js';
import { span } from '../common/tracing/otel.js';
import { PgService } from '../db/pg.service.js';

import { REDIS_CONN, bootstrapContext } from './bootstrap.js';

const QUEUE = 'alerts-ingest';
const ctx = await bootstrapContext();
const db = ctx.get(PgService);
const redis = ctx.get(RedisService);
const queue = new Queue(QUEUE, { connection: REDIS_CONN() });

await queue.upsertJobScheduler('every-60s', { every: 60_000 });

// Each tick wraps the three feeds in a parent span; per-feed spans nest
// inside so the trace explorer attributes 'alert ingest is slow' to
// whichever upstream caused it.
const worker = new Worker(QUEUE, async (job) => {
  await span(
    'alerts-ingest.tick',
    { 'job.id': String(job.id ?? ''), 'job.attempts': job.attemptsMade },
    async () => {
      await span('alerts-ingest.noaa', { 'alerts.source': 'NOAA' }, ingestNoaa);
      await span('alerts-ingest.dwd', { 'alerts.source': 'DWD' }, ingestDwd);
      await span('alerts-ingest.meteoalarm', { 'alerts.source': 'METEOALARM' }, ingestMeteoalarm);
    },
  );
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

/**
 * DWD (Deutscher Wetterdienst) — public CAP-as-JSON warnings feed.
 *
 * Endpoint: https://maps.dwd.de/geoserver/dwd/Warnungen_Gemeinden/wfs?... returning
 * a `WarnWetter`-style JSON envelope. Each warning carries CAP semantics (severity,
 * urgency, certainty, polygon as WKT). We accept the simpler `dwd-warn-app` JSON
 * shape commonly mirrored by partners.
 */
async function ingestDwd() {
  const url = process.env.DWD_ALERTS_URL ?? 'https://www.dwd.de/DWD/warnungen/warnapp/json/warnings.json';
  try {
    const r = await fetch(url, {
      headers: { accept: 'application/json', 'user-agent': 'WeatherlyX/1.0 (alerts@weatherlyx.app)' },
      signal: AbortSignal.timeout(6000),
    });
    if (!r.ok) return;
    let body = await r.text();
    // Some DWD endpoints wrap JSON in `warnWetter.loadWarnings(...)`. Strip if present.
    const m = /^\s*warnWetter\.\w+\s*\((.*)\);?\s*$/s.exec(body);
    if (m && m[1]) body = m[1];
    const j = JSON.parse(body) as DwdWarnings;
    for (const [, list] of Object.entries(j.warnings ?? {})) {
      for (const w of list as DwdWarning[]) await upsertAlertFromDwd(w);
    }
  } catch (e) {
    console.warn('dwd ingest skipped:', (e as Error).message);
  }
}

/**
 * Meteoalarm — pan-European CAP feed.
 *
 * RSS index → per-region CAP-XML documents. We poll the lightweight ATOM index
 * and only fetch documents whose `updated` is newer than the latest seen.
 */
async function ingestMeteoalarm() {
  const indexUrl = process.env.METEOALARM_INDEX_URL ?? 'https://feeds.meteoalarm.org/feeds/meteoalarm-legacy-atom-europe';
  const parser = new XMLParser({ ignoreAttributes: false, attributeNamePrefix: '@_' });
  try {
    const r = await fetch(indexUrl, {
      headers: { accept: 'application/atom+xml', 'user-agent': 'WeatherlyX/1.0 (alerts@weatherlyx.app)' },
      signal: AbortSignal.timeout(6000),
    });
    if (!r.ok) return;
    const text = await r.text();
    const feed = parser.parse(text) as MeteoalarmAtomFeed;
    const entries = Array.isArray(feed.feed?.entry) ? feed.feed!.entry! : (feed.feed?.entry ? [feed.feed.entry] : []);
    for (const entry of entries) {
      const links: AtomLink[] = Array.isArray(entry.link) ? entry.link : entry.link ? [entry.link] : [];
      const capLink = links.find((l) => (l['@_type'] ?? '').includes('cap+xml')) ?? links[0];
      const href = capLink?.['@_href'];
      if (!href) continue;
      const lastSeenKey = `meteoalarm:seen:${href}`;
      const updated = entry.updated ?? '';
      const prev = await redis.raw().get(lastSeenKey);
      if (prev === updated) continue;
      try {
        const capRes = await fetch(href, {
          headers: { accept: 'application/cap+xml', 'user-agent': 'WeatherlyX/1.0 (alerts@weatherlyx.app)' },
          signal: AbortSignal.timeout(5000),
        });
        if (!capRes.ok) continue;
        const cap = parser.parse(await capRes.text()) as CapDocument;
        await upsertAlertFromCap(cap, href);
        await redis.raw().set(lastSeenKey, updated, 'EX', 86_400 * 3);
      } catch (innerErr) {
        console.warn('meteoalarm cap fetch failed', (innerErr as Error).message);
      }
    }
  } catch (e) {
    console.warn('meteoalarm ingest skipped:', (e as Error).message);
  }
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

/* ---------- DWD ingest ---------- */

interface DwdWarning {
  regionName: string;
  level: number;
  start: number;        // epoch ms
  end?: number | null;
  event: string;
  headline: string;
  description: string;
  instruction?: string;
}
interface DwdWarnings {
  time?: number;
  warnings?: Record<string, DwdWarning[]>;
}

async function upsertAlertFromDwd(w: DwdWarning): Promise<void> {
  // DWD levels: 1=Minor (yellow), 2=Moderate (orange), 3=Severe (red), 4=Extreme (purple)
  const severity = (['minor', 'minor', 'moderate', 'severe', 'extreme'] as const)[Math.min(4, Math.max(0, w.level))] ?? 'unknown';
  const sql = db.query();
  const startsAt = new Date(w.start).toISOString();
  const endsAt = w.end ? new Date(w.end).toISOString() : null;
  // DWD warnings lack polygon geometry in the warnapp JSON. We anchor them to
  // a virtual point built from the region's centroid stored in `dwd_regions`,
  // falling back to a country-wide marker so the row is still queryable.
  await sql`
    INSERT INTO alerts (source, severity, category, certainty, starts_at, ends_at,
                        headline, body, areas, geom)
    VALUES (
      'DWD',
      ${severity},
      ${normalizeCategory(w.event)},
      'observed',
      ${startsAt},
      ${endsAt},
      ${w.headline},
      ${`${w.description}${w.instruction ? `\n\n${w.instruction}` : ''}`},
      ${[w.regionName]},
      COALESCE(
        (SELECT geom FROM dwd_regions WHERE name = ${w.regionName} LIMIT 1),
        ST_GeomFromText('POLYGON((5.5 47, 15.5 47, 15.5 55, 5.5 55, 5.5 47))', 4326)::geography
      )
    )
    ON CONFLICT DO NOTHING
  `;
  await redis.raw().publish('alerts:new', JSON.stringify({ source: 'DWD', id: `${w.regionName}:${w.start}` }));
}

/* ---------- Meteoalarm CAP ingest ---------- */

interface AtomLink { '@_href'?: string; '@_rel'?: string; '@_type'?: string }
interface AtomEntry {
  id?: string;
  title?: string;
  updated?: string;
  summary?: string;
  link?: AtomLink | AtomLink[];
}
interface MeteoalarmAtomFeed {
  feed?: { entry?: AtomEntry | AtomEntry[] };
}

interface CapInfo {
  category?: string;
  event?: string;
  urgency?: string;
  severity?: string;
  certainty?: string;
  effective?: string;
  onset?: string;
  expires?: string;
  headline?: string;
  description?: string;
  instruction?: string;
  language?: string;
  area?: CapArea | CapArea[];
}
interface CapArea {
  areaDesc?: string;
  polygon?: string | string[];
  geocode?: { valueName: string; value: string } | Array<{ valueName: string; value: string }>;
}
interface CapDocument {
  alert?: {
    identifier?: string;
    sender?: string;
    sent?: string;
    status?: string;
    msgType?: string;
    scope?: string;
    info?: CapInfo | CapInfo[];
  };
}

async function upsertAlertFromCap(doc: CapDocument, source: string): Promise<void> {
  if (!doc.alert) return;
  const infos = Array.isArray(doc.alert.info) ? doc.alert.info : doc.alert.info ? [doc.alert.info] : [];
  // Prefer the English-language info block; fall back to the first available.
  const info = infos.find((i) => (i.language ?? '').toLowerCase().startsWith('en'))
            ?? infos[0];
  if (!info) return;

  const severity = normalizeSeverity(info.severity ?? '');
  const certainty = normalizeCertainty(info.certainty ?? '');
  const category = normalizeCategory(info.event ?? info.category ?? 'other');
  const areas = Array.isArray(info.area) ? info.area : info.area ? [info.area] : [];
  const polygons = areas.flatMap((a) => {
    const raw = a.polygon;
    if (!raw) return [];
    return Array.isArray(raw) ? raw : [raw];
  });
  const geomGeoJson = capPolygonsToGeoJson(polygons);
  if (!geomGeoJson) return;

  const sql = db.query();
  await sql`
    INSERT INTO alerts (source, severity, category, certainty, starts_at, ends_at,
                        headline, body, areas, geom)
    VALUES (
      ${source.includes('meteoalarm') ? 'METEOALARM' : 'CAP'},
      ${severity},
      ${category},
      ${certainty},
      ${info.effective ?? info.onset ?? new Date().toISOString()},
      ${info.expires ?? null},
      ${info.headline ?? info.event ?? 'Severe weather'},
      ${[info.description, info.instruction].filter(Boolean).join('\n\n')},
      ${areas.map((a) => a.areaDesc ?? '').filter(Boolean)},
      ST_GeomFromGeoJSON(${JSON.stringify(geomGeoJson)})::geography
    )
    ON CONFLICT DO NOTHING
  `;
  await redis.raw().publish('alerts:new', JSON.stringify({
    source: 'METEOALARM',
    id: doc.alert.identifier ?? source,
  }));
}

/**
 * CAP polygon strings are space-separated "lat,lon" pairs forming a closed
 * ring. Convert to a GeoJSON MultiPolygon — order is (lon, lat) per RFC 7946.
 */
function capPolygonsToGeoJson(polygons: string[]): { type: 'MultiPolygon'; coordinates: number[][][][] } | null {
  const rings: number[][][] = [];
  for (const polyText of polygons) {
    const ring = polyText
      .trim()
      .split(/\s+/)
      .map((pair) => pair.split(',').map(Number))
      .filter((p): p is [number, number] => p.length === 2 && !p.some(Number.isNaN))
      .map(([lat, lon]) => [lon, lat]);
    if (ring.length >= 4) rings.push(ring);
  }
  if (rings.length === 0) return null;
  return { type: 'MultiPolygon', coordinates: rings.map((r) => [r]) };
}

// eslint-disable-next-line no-console -- workers log startup to stdout for the docker logs view
console.log('alerts-ingest worker running');
process.once('SIGTERM', async () => { await worker.close(); await ctx.close(); process.exit(0); });
