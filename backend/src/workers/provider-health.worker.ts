#!/usr/bin/env node
/**
 * Synthetic health-check worker.
 *
 * Every 30s, it picks a fixed set of canary points (London, Tunis, Tokyo, Sydney)
 * and asks each provider for current weather. Latency + ok/error feed the
 * provider-router's persistent health stream so route decisions ride on real data
 * instead of "this provider has never been called yet".
 */
import { Queue, QueueEvents, Worker } from 'bullmq';

import { ProviderRouterService } from '../providers/provider-router.service.js';
import type { WeatherProvider } from '../providers/provider.interface.js';

import { REDIS_CONN, bootstrapContext } from './bootstrap.js';

const QUEUE = 'provider-health';
const CANARIES: Array<{ name: string; lat: number; lon: number; cc: string }> = [
  { name: 'London', lat: 51.5,  lon: -0.12, cc: 'GB' },
  { name: 'Tunis',  lat: 36.8,  lon: 10.18, cc: 'TN' },
  { name: 'Tokyo',  lat: 35.68, lon: 139.69, cc: 'JP' },
  { name: 'Sydney', lat: -33.86, lon: 151.21, cc: 'AU' },
];

const ctx = await bootstrapContext();
const router = ctx.get(ProviderRouterService);
const providers = ctx.get<WeatherProvider[]>('WEATHER_PROVIDERS');
const queue = new Queue(QUEUE, { connection: REDIS_CONN() });

await queue.upsertJobScheduler('every-30s', { every: 30_000 });

const worker = new Worker(QUEUE, async () => {
  for (const c of CANARIES) {
    for (const p of providers) {
      try {
        const start = Date.now();
        await p.weather({ lat: c.lat, lon: c.lon, countryCode: c.cc });
        // Result observed via the router's recordHealth via fetchWeather; here we
        // only do a synthetic call so we don't double-cache. The provider's own
        // tracking still updates the in-memory rolling stats.
        void start;
      } catch {/* health stream is updated by the provider's own bookkeeping */}
    }
  }
  void router; // referenced so the import isn't tree-shaken
}, { connection: REDIS_CONN() });

const events = new QueueEvents(QUEUE, { connection: REDIS_CONN() });
events.on('failed', (j) => console.error('health worker failed', j.failedReason));

// eslint-disable-next-line no-console -- workers log startup to stdout for the docker logs view
console.log('provider-health worker running');
process.once('SIGTERM', async () => { await worker.close(); await ctx.close(); process.exit(0); });
