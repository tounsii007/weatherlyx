#!/usr/bin/env node
/**
 * Daily-summary sender worker.
 *
 * Sends a once-a-day morning forecast to every push subscription whose
 * `types[]` includes `'daily'`. Mirrors the alerts/push worker style:
 * a BullMQ repeatable job + the shared `PushSenderService` transport.
 *
 * Scheduling
 * - The job ticks every 15 minutes. On each tick it computes the *local* time
 *   at each subscription's place (from the place's IANA timezone) and only
 *   fires for subs whose local hour is the configured morning hour (default
 *   07:00, the 07:00–07:14 window). A 15-min cadence aligned to the hour means
 *   every place's morning is covered exactly once.
 *
 * Idempotency
 * - A Redis key `daily:sent:{sub_id}:{localDate}` (TTL ~26h) guarantees each
 *   subscription gets at most one summary per *local* calendar day, even across
 *   overlapping ticks or worker restarts.
 *
 * Best-effort
 * - Weather/coords that can't be resolved → that sub is skipped, never crashes
 *   the tick. A single failed send is caught and (if the token is dead) the row
 *   is pruned, exactly like the fanout worker.
 */
import { conditionToLabel, type CurrentWeather, type DailyPoint } from '@weatherlyx/shared';
import { Queue, QueueEvents, Worker } from 'bullmq';

import { RedisService } from '../cache/redis.service.js';
import { span } from '../common/tracing/otel.js';
import { PgService } from '../db/pg.service.js';
import { LocationsService } from '../locations/locations.service.js';
import { ProviderRouterService } from '../providers/provider-router.service.js';
import { PushSenderService } from '../push/push-sender.service.js';

import { REDIS_CONN, bootstrapContext } from './bootstrap.js';

const QUEUE = 'daily-summary';

/** Local hour (0–23) at which to send the morning summary. */
const SEND_HOUR = Number(process.env['DAILY_SUMMARY_HOUR'] ?? 7);
/** TTL on the per-sub-per-day dedup key — a touch over 24h so it always
 *  outlives the local day that produced it. */
const DEDUPE_TTL_S = 26 * 3600;

const ctx = await bootstrapContext();
const db = ctx.get(PgService);
const redis = ctx.get(RedisService);
const router = ctx.get(ProviderRouterService);
const locations = ctx.get(LocationsService);
const sender = ctx.get(PushSenderService);
const queue = new Queue(QUEUE, { connection: REDIS_CONN() });

// Tick every 15 minutes. The local-hour gate + per-day dedup key make the
// exact tick alignment unimportant — a sub fires once on the first tick that
// lands inside its local morning hour, then is deduped for the rest of the day.
await queue.upsertJobScheduler('every-15m', { every: 15 * 60_000 });

interface DailySubRow {
  sub_id: string;
  platform: 'web' | 'android' | 'ios';
  token: string;
  place_id: number;
}

const worker = new Worker(QUEUE, async (job) => {
  await span(
    'daily-summary.tick',
    { 'job.id': String(job.id ?? '') },
    async () => {
      const sql = db.query();
      const subs = (await sql`
        SELECT id AS sub_id, platform, token, place_id
          FROM push_subs
         WHERE 'daily' = ANY(types)
           AND place_id IS NOT NULL
      `) as unknown as DailySubRow[];

      // Group by place so we resolve coords + fetch the forecast once per
      // place rather than once per subscriber.
      const byPlace = new Map<number, DailySubRow[]>();
      for (const s of subs) {
        const list = byPlace.get(s.place_id);
        if (list) list.push(s);
        else byPlace.set(s.place_id, [s]);
      }

      for (const [placeId, placeSubs] of byPlace) {
        await processPlace(placeId, placeSubs);
      }
    },
  );
}, { connection: REDIS_CONN() });

async function processPlace(placeId: number, placeSubs: DailySubRow[]): Promise<void> {
  // Resolve the place first so we have its timezone for the local-hour gate.
  // If it can't be resolved, skip every sub for it (best-effort).
  let place;
  try {
    place = await locations.byId(placeId);
  } catch {
    return;
  }

  const localHour = localHourIn(place.timezone);
  if (localHour !== SEND_HOUR) return; // not this place's morning yet

  const localDate = localDateIn(place.timezone);

  // Only fetch weather if at least one sub here still needs sending today.
  const pending: DailySubRow[] = [];
  for (const s of placeSubs) {
    const key = `daily:sent:${s.sub_id}:${localDate}`;
    const isNew = await redis.raw().setnx(key, '1');
    if (!isNew) continue;
    await redis.raw().expire(key, DEDUPE_TTL_S);
    pending.push(s);
  }
  if (pending.length === 0) return;

  let current: CurrentWeather;
  let today: DailyPoint | undefined;
  try {
    const { data } = await router.fetchWeather({
      lat: place.lat,
      lon: place.lon,
      countryCode: place.countryCode,
      hours: 24,
      days: 1,
    });
    current = data.current;
    today = data.daily[0];
  } catch (e) {
    // Couldn't fetch weather — release the dedup keys so the next tick (still
    // inside the morning window) can retry instead of silently skipping today.
    for (const s of pending) await redis.raw().del(`daily:sent:${s.sub_id}:${localDate}`).catch(() => {});
    console.warn(`daily-summary: weather fetch failed for place ${placeId}: ${(e as Error).message}`);
    return;
  }
  if (!today) {
    console.warn(`daily-summary: no daily forecast for place ${placeId} — skipping`);
    return;
  }

  const title = `Today in ${place.name}`;
  const body = composeSummary(place.name, current, today);

  for (const s of pending) {
    try {
      await span(
        'daily-summary.deliver',
        { 'push.platform': s.platform, 'push.sub_id': s.sub_id },
        () => sender.send({ platform: s.platform, token: s.token, title, body }),
      );
    } catch (e) {
      console.warn(`daily-summary send failed (${s.platform})`, (e as Error).message);
      if (PushSenderService.isFatalTokenError(e as Error)) {
        await db.query()`DELETE FROM push_subs WHERE id::text = ${s.sub_id}`.catch(() => {});
      }
    }
  }
}

/**
 * Short morning line, e.g.
 *   "Berlin: Partly cloudy, 12–19°, 30% rain"
 *
 * Temperatures are the day's min–max in °C (the canonical unit the router
 * returns); rain chance is the daily max precipitation probability. Pieces that
 * a provider can't deliver are dropped rather than shown as a blank/NaN.
 */
function composeSummary(name: string, current: CurrentWeather, today: DailyPoint): string {
  const condition = conditionToLabel[today.condition] ?? conditionToLabel[current.condition] ?? 'Mixed';
  const min = Math.round(today.temperatureMin);
  const max = Math.round(today.temperatureMax);
  const parts = [`${name}: ${condition}`, `${min}–${max}°`];
  if (today.precipitationProbability != null) {
    parts.push(`${Math.round(today.precipitationProbability)}% rain`);
  }
  return parts.join(', ');
}

/** Local hour-of-day (0–23) for an IANA timezone, via Intl (no tz dep). */
function localHourIn(timezone: string): number {
  try {
    const hh = new Intl.DateTimeFormat('en-US', {
      timeZone: timezone, hour: '2-digit', hour12: false,
    }).format(new Date());
    // '24' is emitted by some engines for midnight — normalize to 0.
    const n = Number(hh);
    return Number.isFinite(n) ? n % 24 : -1;
  } catch {
    return -1; // unknown timezone → never matches SEND_HOUR, so we skip safely
  }
}

/** Local calendar date (YYYY-MM-DD) for an IANA timezone. */
function localDateIn(timezone: string): string {
  try {
    // en-CA renders ISO-style YYYY-MM-DD.
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: timezone, year: 'numeric', month: '2-digit', day: '2-digit',
    }).format(new Date());
  } catch {
    return new Date().toISOString().slice(0, 10);
  }
}

const events = new QueueEvents(QUEUE, { connection: REDIS_CONN() });
events.on('failed', (j) => console.error('daily-summary worker failed', j.failedReason));

// eslint-disable-next-line no-console -- workers log startup to stdout for the docker logs view
console.log('daily-summary worker running');
process.once('SIGTERM', async () => { await worker.close(); await ctx.close(); process.exit(0); });
