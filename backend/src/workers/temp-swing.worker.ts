#!/usr/bin/env node
/**
 * Temperature-swing sender worker.
 *
 * Sends a once-a-day morning heads-up to every push subscription whose
 * `types[]` includes `'tempswing'` when tomorrow's high differs sharply from
 * today's (|Δ| ≥ SWING_THRESHOLD_C). Mirrors the daily-summary worker: a BullMQ
 * repeatable job + the shared `PushSenderService` transport.
 *
 * Scheduling
 * - Ticks every 15 minutes. On each tick it computes the *local* time at each
 *   subscription's place and only fires for subs whose local hour is the
 *   configured morning hour (default 07:00). A 15-min cadence aligned to the
 *   hour covers every place's morning exactly once.
 *
 * Quiet hours
 * - Even at the morning send-hour, a sub whose local quiet-hours window covers
 *   that hour is skipped (see `isQuietHour`). Shared with the daily/rain senders.
 *
 * Idempotency
 * - A Redis key `tempswing:sent:{sub_id}:{localDate}` (TTL ~26h) guarantees each
 *   subscription gets at most one swing alert per *local* calendar day.
 *
 * Best-effort
 * - Weather/coords that can't be resolved → that sub is skipped, never crashes
 *   the tick. A single failed send is caught and (if the token is dead) the row
 *   is pruned, exactly like the fanout worker.
 */
import type { DailyPoint } from '@weatherlyx/shared';
import { Queue, QueueEvents, Worker } from 'bullmq';

import { RedisService } from '../cache/redis.service.js';
import { span } from '../common/tracing/otel.js';
import { PgService } from '../db/pg.service.js';
import { LocationsService } from '../locations/locations.service.js';
import { ProviderRouterService } from '../providers/provider-router.service.js';
import { PushSenderService } from '../push/push-sender.service.js';

import { REDIS_CONN, bootstrapContext } from './bootstrap.js';
import { localDateIn, localHourIn } from './local-time.js';
import { detectTempSwing, isQuietHour } from './temp-swing.js';

const QUEUE = 'temp-swing';

/** Local hour (0–23) at which to send the swing heads-up. Shares the daily
 *  summary's morning slot by default so a user opted into both gets them
 *  together. */
const SEND_HOUR = Number(process.env['TEMP_SWING_HOUR'] ?? process.env['DAILY_SUMMARY_HOUR'] ?? 7);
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

// Tick every 15 minutes. The local-hour gate + per-day dedup key make the exact
// tick alignment unimportant — a sub fires once on the first tick inside its
// local morning hour, then is deduped for the rest of the day.
await queue.upsertJobScheduler('every-15m', { every: 15 * 60_000 });

interface SwingSubRow {
  sub_id: string;
  platform: 'web' | 'android' | 'ios';
  token: string;
  place_id: number;
  quiet_from: number | null;
  quiet_to: number | null;
}

const worker = new Worker(QUEUE, async (job) => {
  await span(
    'temp-swing.tick',
    { 'job.id': String(job.id ?? '') },
    async () => {
      const sql = db.query();
      const subs = (await sql`
        SELECT id AS sub_id, platform, token, place_id, quiet_from, quiet_to
          FROM push_subs
         WHERE 'tempswing' = ANY(types)
           AND place_id IS NOT NULL
      `) as unknown as SwingSubRow[];

      // Group by place so we resolve coords + fetch the forecast once per place
      // rather than once per subscriber.
      const byPlace = new Map<number, SwingSubRow[]>();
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

async function processPlace(placeId: number, placeSubs: SwingSubRow[]): Promise<void> {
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

  // Only the subs that (a) still need sending today and (b) aren't inside their
  // quiet-hours window claim a dedup key. Quiet subs are left un-keyed so they
  // can be reconsidered tomorrow.
  const pending: SwingSubRow[] = [];
  for (const s of placeSubs) {
    if (isQuietHour(localHour, s.quiet_from, s.quiet_to)) continue;
    const key = `tempswing:sent:${s.sub_id}:${localDate}`;
    const isNew = await redis.raw().setnx(key, '1');
    if (!isNew) continue;
    await redis.raw().expire(key, DEDUPE_TTL_S);
    pending.push(s);
  }
  if (pending.length === 0) return;

  let today: DailyPoint | undefined;
  let tomorrow: DailyPoint | undefined;
  try {
    const { data } = await router.fetchWeather({
      lat: place.lat,
      lon: place.lon,
      countryCode: place.countryCode,
      hours: 1,
      days: 2,
    });
    today = data.daily[0];
    tomorrow = data.daily[1];
  } catch (e) {
    // Couldn't fetch weather — release the dedup keys so the next tick (still
    // inside the morning window) can retry instead of silently skipping today.
    for (const s of pending) await redis.raw().del(`tempswing:sent:${s.sub_id}:${localDate}`).catch(() => {});
    console.warn(`temp-swing: weather fetch failed for place ${placeId}: ${(e as Error).message}`);
    return;
  }

  const swing = detectTempSwing(today?.temperatureMax, tomorrow?.temperatureMax);
  if (swing == null) return; // not a big-enough change → nothing to send today

  const title = `Tomorrow ${swing.warmer ? 'warmer' : 'colder'} in ${place.name}`;
  const body = `Tomorrow ${swing.warmer ? 'warmer' : 'colder'} in ${place.name}: ${swing.todayC}°→${swing.tomorrowC}°`;

  for (const s of pending) {
    try {
      await span(
        'temp-swing.deliver',
        { 'push.platform': s.platform, 'push.sub_id': s.sub_id },
        () => sender.send({ platform: s.platform, token: s.token, title, body }),
      );
    } catch (e) {
      console.warn(`temp-swing send failed (${s.platform})`, (e as Error).message);
      if (PushSenderService.isFatalTokenError(e as Error)) {
        await db.query()`DELETE FROM push_subs WHERE id::text = ${s.sub_id}`.catch(() => {});
      }
    }
  }
}

const events = new QueueEvents(QUEUE, { connection: REDIS_CONN() });
events.on('failed', (j) => console.error('temp-swing worker failed', j.failedReason));

// eslint-disable-next-line no-console -- workers log startup to stdout for the docker logs view
console.log('temp-swing worker running');
process.once('SIGTERM', async () => { await worker.close(); await ctx.close(); process.exit(0); });
