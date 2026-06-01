#!/usr/bin/env node
/**
 * Push fanout worker.
 *
 * Subscribes to the `alerts:new` Redis channel. For each alert, finds all push
 * subscriptions whose place intersects the alert polygon, and sends the
 * appropriate platform-specific notification (FCM for Android, APNs for iOS,
 * Web Push for browsers).
 *
 * Idempotency: each (alert_id, sub_id) pair is hashed into a 24h dedupe key, so
 * repeated alert mentions don't double-notify the user.
 *
 * The platform transports (web-push / APNs / FCM) live in the shared
 * `PushSenderService` so the daily-summary and rain-start senders reuse the
 * exact same delivery path.
 */
import { Worker, Queue } from 'bullmq';

import { RedisService } from '../cache/redis.service.js';
import { span } from '../common/tracing/otel.js';
import { PgService } from '../db/pg.service.js';
import { PushSenderService } from '../push/push-sender.service.js';

import { REDIS_CONN, bootstrapContext } from './bootstrap.js';

const QUEUE = 'push-fanout';
const ctx = await bootstrapContext();
const db = ctx.get(PgService);
const redis = ctx.get(RedisService);
const sender = ctx.get(PushSenderService);
const queue = new Queue(QUEUE, { connection: REDIS_CONN() });

await redis.raw().subscribe('alerts:new');
redis.raw().on('message', async (_channel, payload) => {
  const { id } = JSON.parse(payload) as { id: string };
  await queue.add('fanout', { alertId: id });
});

interface SubRow {
  sub_id: string;
  platform: 'web' | 'android' | 'ios';
  token: string;
  headline: string;
  body: string;
  url?: string;
}

const worker = new Worker(QUEUE, async (job) => {
  const { alertId } = job.data as { alertId: string };
  await span(
    'push-fanout.job',
    { 'job.id': String(job.id ?? ''), 'alert.id': alertId },
    async () => {
  const sql = db.query();
  const subs = (await span(
    'push-fanout.match-subscriptions',
    { 'alert.id': alertId },
    async () => sql`
      SELECT s.id AS sub_id, s.platform, s.token, s.types,
             a.headline, a.body
        FROM alerts a
        JOIN places p ON ST_Intersects(a.geom, p.geom)
        JOIN push_subs s ON s.place_id = p.id
       WHERE a.id::text = ${alertId}
         AND a.severity = ANY(s.types)
    `,
  )) as unknown as SubRow[];

  for (const s of subs) {
    const dedupeKey = `push:dedupe:${alertId}:${s.sub_id}`;
    const isNew = await redis.raw().setnx(dedupeKey, '1');
    if (!isNew) continue;
    await redis.raw().expire(dedupeKey, 86_400);

    // Per-subscription frequency cap. Without this, a noisy weather event
    // (e.g. a flood-warning region issued and re-issued every 5 minutes)
    // can produce 12 notifications an hour to the same user, which is the
    // #1 reason people uninstall a weather app.
    //
    // Cap: 6 notifications per subscription per hour. Capped per-sub
    // rather than per-user because a user with three saved places that all
    // border the same storm should still see them all surface — they're
    // distinct places worth telling about.
    if (await isFrequencyCapped(s.sub_id)) {
      console.warn(`push freq-cap hit (${s.sub_id}) — skipping ${alertId}`);
      continue;
    }
    try {
      await span(
        'push-fanout.deliver',
        { 'push.platform': s.platform, 'push.sub_id': s.sub_id },
        () => sender.send({ platform: s.platform, token: s.token, title: s.headline, body: s.body, url: s.url }),
      );
      await bumpFrequencyWindow(s.sub_id);
    } catch (e) {
      console.warn(`push send failed (${s.platform})`, (e as Error).message);
      await maybeDeactivateOnFatalError(s, e as Error);
    }
  }
    },
  );
}, { connection: REDIS_CONN(), concurrency: 8 });

const FREQ_MAX_PER_HOUR = Number(process.env.PUSH_FREQ_MAX_PER_HOUR ?? 6);

async function isFrequencyCapped(subId: string): Promise<boolean> {
  const key = `push:freq:${subId}`;
  const raw = await redis.raw().get(key);
  return raw ? Number(raw) >= FREQ_MAX_PER_HOUR : false;
}

async function bumpFrequencyWindow(subId: string): Promise<void> {
  const key = `push:freq:${subId}`;
  const pipe = redis.raw().multi().incr(key).expire(key, 3600);
  await pipe.exec();
}

/**
 * On hard delivery failures the device token is dead (uninstalled / changed).
 * Remove the row so we stop hammering the gateway.
 */
async function maybeDeactivateOnFatalError(s: SubRow, err: Error): Promise<void> {
  if (!PushSenderService.isFatalTokenError(err)) return;
  const sql = db.query();
  await sql`DELETE FROM push_subs WHERE id::text = ${s.sub_id}`;
}

// eslint-disable-next-line no-console -- workers log startup to stdout for the docker logs view
console.log('push-fanout worker running');
process.once('SIGTERM', async () => {
  await worker.close();
  await ctx.close();
  process.exit(0);
});
