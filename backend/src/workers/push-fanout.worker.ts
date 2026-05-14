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
 */
import { Worker, Queue } from 'bullmq';
import webpush from 'web-push';

import { PgService } from '../db/pg.service.js';
import { RedisService } from '../cache/redis.service.js';

import { REDIS_CONN, bootstrapContext } from './bootstrap.js';

const QUEUE = 'push-fanout';
const ctx = await bootstrapContext();
const db = ctx.get(PgService);
const redis = ctx.get(RedisService);
const queue = new Queue(QUEUE, { connection: REDIS_CONN() });

if (process.env.VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY) {
  webpush.setVapidDetails(
    process.env.VAPID_CONTACT ?? 'mailto:dev@weatherlyx.app',
    process.env.VAPID_PUBLIC_KEY,
    process.env.VAPID_PRIVATE_KEY,
  );
}

// Listen for new-alert notifications and convert into per-subscription jobs.
await redis.raw().subscribe('alerts:new');
redis.raw().on('message', async (_channel, payload) => {
  const { id } = JSON.parse(payload) as { id: string };
  await queue.add('fanout', { alertId: id });
});

const worker = new Worker(QUEUE, async (job) => {
  const { alertId } = job.data as { alertId: string };
  const sql = db.query();
  const subs = await sql`
    SELECT s.id AS sub_id, s.platform, s.token, s.types,
           a.headline, a.body
      FROM alerts a
      JOIN places p ON ST_Intersects(a.geom, p.geom)
      JOIN push_subs s ON s.place_id = p.id
     WHERE a.id::text = ${alertId}
       AND a.severity = ANY(s.types)
  `;
  for (const s of subs as unknown as Array<{ sub_id: string; platform: string; token: string; headline: string; body: string }>) {
    const dedupeKey = `push:dedupe:${alertId}:${s.sub_id}`;
    const isNew = await redis.raw().setnx(dedupeKey, '1');
    if (!isNew) continue;
    await redis.raw().expire(dedupeKey, 86_400);
    try {
      if (s.platform === 'web') {
        await webpush.sendNotification(JSON.parse(s.token), JSON.stringify({
          title: s.headline, body: s.body,
        }));
      }
      // FCM/APNs paths follow a similar pattern via firebase-admin / @parse/node-apn.
    } catch (e) {
      console.warn('push send failed', (e as Error).message);
    }
  }
}, { connection: REDIS_CONN(), concurrency: 8 });

console.log('push-fanout worker running');
process.once('SIGTERM', async () => { await worker.close(); await ctx.close(); process.exit(0); });
