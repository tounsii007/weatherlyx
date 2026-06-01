#!/usr/bin/env node
/**
 * Rain-start sender worker.
 *
 * Notifies every push subscription whose `types[]` includes `'rain'` the moment
 * the minute-scale nowcast shows precipitation about to begin. Mirrors the
 * alerts/push worker style: a BullMQ repeatable job + the shared
 * `PushSenderService` transport.
 *
 * Scheduling
 * - Ticks every ~10 minutes. Each tick pulls the minute nowcast per place and
 *   looks for a dry→wet transition inside the next ~30 minutes.
 *
 * Detection
 * - "Rain starting" means the series is dry *now* and the first wet step (rate
 *   ≥ WET_THRESHOLD_MMH) lands within LOOKAHEAD_MIN. If it's already raining at
 *   the head of the series, that's not a start event — skip it.
 *
 * Idempotency
 * - A Redis key `rain:sent:{sub_id}` (TTL ~60 min) fires the alert once per
 *   event. The TTL naturally re-arms after the shower passes so a *second*
 *   front later in the day can still notify.
 *
 * Best-effort
 * - No nowcast / no coords / no transition → skip the place. A single failed
 *   send is caught; a dead token prunes its row, like the fanout worker.
 */
import type { MinutelyPoint } from '@weatherlyx/shared';
import { Queue, QueueEvents, Worker } from 'bullmq';

import { RedisService } from '../cache/redis.service.js';
import { span } from '../common/tracing/otel.js';
import { PgService } from '../db/pg.service.js';
import { LocationsService } from '../locations/locations.service.js';
import { ProviderRouterService } from '../providers/provider-router.service.js';
import { PushSenderService } from '../push/push-sender.service.js';

import { REDIS_CONN, bootstrapContext } from './bootstrap.js';
import { localHourIn } from './local-time.js';
import { detectRainOnset } from './rain-onset.js';
import { isQuietHour } from './temp-swing.js';

const QUEUE = 'rain-start';

/** Per-sub dedup TTL: one ping per event, re-arming ~hourly for later fronts. */
const DEDUPE_TTL_S = 60 * 60;

const ctx = await bootstrapContext();
const db = ctx.get(PgService);
const redis = ctx.get(RedisService);
const router = ctx.get(ProviderRouterService);
const locations = ctx.get(LocationsService);
const sender = ctx.get(PushSenderService);
const queue = new Queue(QUEUE, { connection: REDIS_CONN() });

await queue.upsertJobScheduler('every-10m', { every: 10 * 60_000 });

interface RainSubRow {
  sub_id: string;
  platform: 'web' | 'android' | 'ios';
  token: string;
  place_id: number;
  quiet_from: number | null;
  quiet_to: number | null;
}

const worker = new Worker(QUEUE, async (job) => {
  await span(
    'rain-start.tick',
    { 'job.id': String(job.id ?? '') },
    async () => {
      const sql = db.query();
      const subs = (await sql`
        SELECT id AS sub_id, platform, token, place_id, quiet_from, quiet_to
          FROM push_subs
         WHERE 'rain' = ANY(types)
           AND place_id IS NOT NULL
      `) as unknown as RainSubRow[];

      const byPlace = new Map<number, RainSubRow[]>();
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

async function processPlace(placeId: number, placeSubs: RainSubRow[]): Promise<void> {
  let place;
  try {
    place = await locations.byId(placeId);
  } catch {
    return; // can't resolve coords → skip this place's subs
  }

  let minutely: MinutelyPoint[] | null | undefined;
  try {
    const { data } = await router.fetchWeather({
      lat: place.lat,
      lon: place.lon,
      countryCode: place.countryCode,
      hours: 1,
      days: 1,
    });
    minutely = data.minutely;
  } catch (e) {
    console.warn(`rain-start: weather fetch failed for place ${placeId}: ${(e as Error).message}`);
    return;
  }

  const onset = detectRainOnset(minutely ?? []);
  if (onset == null) return; // dry, already raining, or no transition in window

  // Local wall-clock at the place, for the quiet-hours gate below.
  const localHour = localHourIn(place.timezone);

  const title = `Rain soon in ${place.name}`;
  const body = `Rain starting in ~${onset.minutes} min in ${place.name}`;

  for (const s of placeSubs) {
    // Respect the sub's quiet hours — skip without claiming the dedup key so a
    // later front (once outside quiet hours) can still notify for this event.
    if (isQuietHour(localHour, s.quiet_from, s.quiet_to)) continue;
    // One ping per event per sub. SETNX returns false if we've already fired
    // within the TTL window, so a still-imminent shower won't re-notify.
    const key = `rain:sent:${s.sub_id}`;
    const isNew = await redis.raw().setnx(key, String(onset.atMs));
    if (!isNew) continue;
    await redis.raw().expire(key, DEDUPE_TTL_S);

    try {
      await span(
        'rain-start.deliver',
        { 'push.platform': s.platform, 'push.sub_id': s.sub_id },
        () => sender.send({ platform: s.platform, token: s.token, title, body }),
      );
    } catch (e) {
      console.warn(`rain-start send failed (${s.platform})`, (e as Error).message);
      if (PushSenderService.isFatalTokenError(e as Error)) {
        await db.query()`DELETE FROM push_subs WHERE id::text = ${s.sub_id}`.catch(() => {});
      }
    }
  }
}

const events = new QueueEvents(QUEUE, { connection: REDIS_CONN() });
events.on('failed', (j) => console.error('rain-start worker failed', j.failedReason));

// eslint-disable-next-line no-console -- workers log startup to stdout for the docker logs view
console.log('rain-start worker running');
process.once('SIGTERM', async () => { await worker.close(); await ctx.close(); process.exit(0); });
