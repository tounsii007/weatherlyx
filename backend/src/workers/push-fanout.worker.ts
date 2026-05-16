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
 * Transport notes
 * - FCM v1 via plain HTTPS with a service-account-signed JWT (RS256). No
 *   `firebase-admin` dep needed — saves ~20 MB and a native build step.
 * - APNs via HTTP/2 (`node:http2`) with token-based auth (ES256 JWT, rotated
 *   hourly per Apple's reuse guidance).
 */
import { createPrivateKey, createSign, randomUUID } from 'node:crypto';
import http2, { type ClientHttp2Session } from 'node:http2';

import { Worker, Queue } from 'bullmq';
import webpush from 'web-push';

import { RedisService } from '../cache/redis.service.js';
import { span } from '../common/tracing/otel.js';
import { PgService } from '../db/pg.service.js';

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
        () => deliver(s),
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

async function deliver(s: SubRow): Promise<void> {
  if (s.platform === 'web') {
    await webpush.sendNotification(JSON.parse(s.token), JSON.stringify({
      title: s.headline, body: s.body, url: s.url,
    }));
    return;
  }
  if (s.platform === 'android') {
    await sendFcm(s.token, s.headline, s.body, s.url);
    return;
  }
  if (s.platform === 'ios') {
    await sendApns(s.token, s.headline, s.body, s.url);
    return;
  }
}

/**
 * On hard delivery failures the device token is dead (uninstalled / changed).
 * Remove the row so we stop hammering the gateway.
 */
async function maybeDeactivateOnFatalError(s: SubRow, err: Error): Promise<void> {
  const msg = err.message.toLowerCase();
  const fatal =
    msg.includes('not registered') ||
    msg.includes('invalid registration') ||
    msg.includes('unregistered') ||
    msg.includes('badtoken') ||
    msg.includes('410');
  if (!fatal) return;
  const sql = db.query();
  await sql`DELETE FROM push_subs WHERE id::text = ${s.sub_id}`;
}

/* ---------- FCM HTTP v1 ---------- */

interface ServiceAccountJson {
  client_email: string;
  private_key: string;
  project_id: string;
  token_uri?: string;
}
let fcmToken: { value: string; expiresAt: number } | null = null;
let fcmSa: ServiceAccountJson | null = null;

function loadFcmServiceAccount(): ServiceAccountJson | null {
  if (fcmSa) return fcmSa;
  const raw = process.env.FCM_SERVICE_ACCOUNT_JSON;
  if (!raw) return null;
  try {
    fcmSa = JSON.parse(raw) as ServiceAccountJson;
    return fcmSa;
  } catch {
    console.warn('FCM_SERVICE_ACCOUNT_JSON is not valid JSON — skipping FCM');
    return null;
  }
}

async function fcmAccessToken(): Promise<string | null> {
  const sa = loadFcmServiceAccount();
  if (!sa) return null;
  if (fcmToken && fcmToken.expiresAt - 60_000 > Date.now()) return fcmToken.value;
  const now = Math.floor(Date.now() / 1000);
  const header = base64url(Buffer.from(JSON.stringify({ alg: 'RS256', typ: 'JWT' })));
  const claims = base64url(Buffer.from(JSON.stringify({
    iss: sa.client_email,
    scope: 'https://www.googleapis.com/auth/firebase.messaging',
    aud: sa.token_uri ?? 'https://oauth2.googleapis.com/token',
    exp: now + 3600,
    iat: now,
  })));
  const signingInput = `${header}.${claims}`;
  const sig = createSign('RSA-SHA256').update(signingInput).sign(sa.private_key);
  const jwt = `${signingInput}.${base64url(sig)}`;

  const tokenUri = sa.token_uri ?? 'https://oauth2.googleapis.com/token';
  const res = await fetch(tokenUri, {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: `grant_type=urn:ietf:params:oauth:grant-type:jwt-bearer&assertion=${jwt}`,
  });
  if (!res.ok) throw new Error(`fcm oauth ${res.status}`);
  const j = (await res.json()) as { access_token: string; expires_in: number };
  fcmToken = { value: j.access_token, expiresAt: Date.now() + j.expires_in * 1000 };
  return fcmToken.value;
}

async function sendFcm(deviceToken: string, title: string, body: string, url?: string): Promise<void> {
  const sa = loadFcmServiceAccount();
  if (!sa) return;
  const token = await fcmAccessToken();
  if (!token) return;
  const res = await fetch(`https://fcm.googleapis.com/v1/projects/${sa.project_id}/messages:send`, {
    method: 'POST',
    headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
    body: JSON.stringify({
      message: {
        token: deviceToken,
        notification: { title, body },
        data: url ? { url } : undefined,
        android: { priority: 'HIGH' },
      },
    }),
  });
  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(`fcm ${res.status} ${errText.slice(0, 200)}`);
  }
}

/* ---------- APNs HTTP/2 token auth ---------- */

let apnsSession: ClientHttp2Session | null = null;
let apnsJwt: { value: string; mintedAt: number } | null = null;

function apnsAuthority(): string {
  return process.env.APNS_ENV === 'production'
    ? 'https://api.push.apple.com'
    : 'https://api.sandbox.push.apple.com';
}

function apnsSessionFor(): ClientHttp2Session {
  if (apnsSession && !apnsSession.closed) return apnsSession;
  apnsSession = http2.connect(apnsAuthority());
  apnsSession.on('error', (err) => console.warn('apns session error', err.message));
  apnsSession.on('close', () => { apnsSession = null; });
  return apnsSession;
}

function apnsBearer(): string | null {
  const keyP8 = process.env.APNS_AUTH_KEY_P8;
  const keyId = process.env.APNS_KEY_ID;
  const teamId = process.env.APNS_TEAM_ID;
  if (!keyP8 || !keyId || !teamId) return null;
  // Apple recommends reusing a token for up to 1 hour, refusing tokens older than 1h.
  if (apnsJwt && Date.now() - apnsJwt.mintedAt < 50 * 60 * 1000) return apnsJwt.value;

  const header = base64url(Buffer.from(JSON.stringify({ alg: 'ES256', kid: keyId, typ: 'JWT' })));
  const claims = base64url(Buffer.from(JSON.stringify({
    iss: teamId,
    iat: Math.floor(Date.now() / 1000),
  })));
  const signingInput = `${header}.${claims}`;
  const pkcs8 = keyP8.includes('BEGIN PRIVATE KEY')
    ? keyP8
    : `-----BEGIN PRIVATE KEY-----\n${keyP8}\n-----END PRIVATE KEY-----`;
  const key = createPrivateKey({ key: pkcs8, format: 'pem' });
  const der = createSign('SHA256').update(signingInput).sign({ key, dsaEncoding: 'ieee-p1363' });
  const value = `${signingInput}.${base64url(der)}`;
  apnsJwt = { value, mintedAt: Date.now() };
  return value;
}

async function sendApns(deviceToken: string, title: string, body: string, url?: string): Promise<void> {
  const bearer = apnsBearer();
  const bundleId = process.env.APNS_BUNDLE_ID;
  if (!bearer || !bundleId) return;
  const session = apnsSessionFor();
  const payload = Buffer.from(JSON.stringify({
    aps: { alert: { title, body }, sound: 'default' },
    ...(url ? { url } : {}),
  }));
  await new Promise<void>((resolve, reject) => {
    const req = session.request({
      ':method': 'POST',
      ':path': `/3/device/${deviceToken}`,
      authorization: `bearer ${bearer}`,
      'apns-topic': bundleId,
      'apns-push-type': 'alert',
      'apns-id': randomUUID(),
      'apns-priority': '10',
      'content-type': 'application/json',
      'content-length': payload.length.toString(),
    });
    let status = 0;
    let responseBody = '';
    req.on('response', (h) => { status = Number(h[':status'] ?? 0); });
    req.on('data', (chunk: Buffer) => { responseBody += chunk.toString('utf-8'); });
    req.on('end', () => {
      if (status >= 200 && status < 300) resolve();
      else reject(new Error(`apns ${status} ${responseBody.slice(0, 200)}`));
    });
    req.on('error', reject);
    req.setTimeout(5000, () => req.close());
    req.end(payload);
  });
}

function base64url(buf: Buffer): string {
  return buf.toString('base64').replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_');
}

// eslint-disable-next-line no-console -- workers log startup to stdout for the docker logs view
console.log('push-fanout worker running');
process.once('SIGTERM', async () => {
  await worker.close();
  if (apnsSession && !apnsSession.closed) apnsSession.close();
  await ctx.close();
  process.exit(0);
});
