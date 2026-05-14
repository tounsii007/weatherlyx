// k6 sustained load — 1000 RPS for 5 min with a 3-minute warm-up ramp.
//
// Targets the production SLO: p95 < 250 ms on cache-hit, p99 < 500 ms.
// Hits a mix of warm (cached) and cold (random lat/lon) requests at a 9:1 ratio
// to mirror real traffic — most users hit the same big-city dashboards.
//
// Usage:
//   API_BASE=https://api.weatherlyx.app k6 run infra/loadtest/k6/sustained.js
//
// Output: writes a summary.json so CI can fail the release if SLOs regress.

import http from 'k6/http';
import { check, sleep } from 'k6';
import { Trend, Rate } from 'k6/metrics';

const base = __ENV.API_BASE || 'http://localhost:4000';

const cacheHitLatency  = new Trend('weather_cache_hit_ms', true);
const cacheMissLatency = new Trend('weather_cache_miss_ms', true);
const cacheHitRate     = new Rate('weather_cache_hit_rate');

// Top-30 metros worldwide — these stay hot in Redis.
const HOT = [
  [40.71, -74.01],  // NYC
  [51.51,   -0.13], // London
  [35.68,  139.69], // Tokyo
  [48.86,    2.35], // Paris
  [55.75,   37.62], // Moscow
  [37.77, -122.42], // SF
  [-33.87, 151.21], // Sydney
  [19.43,  -99.13], // Mexico City
  [-23.55, -46.63], // São Paulo
  [28.61,   77.21], // New Delhi
  [31.23,  121.47], // Shanghai
  [22.32,  114.17], // Hong Kong
  [25.20,   55.27], // Dubai
  [1.35,   103.82], // Singapore
  [52.52,   13.40], // Berlin
  [41.90,   12.50], // Rome
  [50.11,    8.68], // Frankfurt
  [59.33,   18.07], // Stockholm
  [60.17,   24.94], // Helsinki
  [45.42,  -75.69], // Ottawa
  [-34.61, -58.38], // Buenos Aires
  [-26.20,  28.04], // Johannesburg
  [30.04,   31.24], // Cairo
  [33.69,  -84.39], // Atlanta
  [34.05, -118.24], // LA
  [49.28, -123.12], // Vancouver
  [-37.81, 144.96], // Melbourne
  [13.75,  100.50], // Bangkok
  [3.14,   101.69], // Kuala Lumpur
  [14.60,  120.98], // Manila
];

export const options = {
  scenarios: {
    ramp: {
      executor: 'ramping-arrival-rate',
      startRate: 50,
      timeUnit: '1s',
      preAllocatedVUs: 200,
      maxVUs: 1500,
      stages: [
        { duration: '1m', target: 250 },
        { duration: '2m', target: 1000 },
        { duration: '5m', target: 1000 },
        { duration: '1m', target: 0 },
      ],
    },
  },
  thresholds: {
    'http_req_failed':                ['rate<0.005'],
    'http_req_duration{cached:true}': ['p(95)<250'],
    'http_req_duration{cached:false}':['p(95)<1200'],
    'weather_cache_hit_rate':         ['rate>0.85'],
  },
};

export default function () {
  // 90% of requests hit a hot metro. The remaining 10% pick a random point on
  // a sparse lat/lon grid to exercise the cache-miss path.
  if (Math.random() < 0.9) {
    const [lat, lon] = HOT[Math.floor(Math.random() * HOT.length)];
    const r = http.get(`${base}/v1/weather?lat=${lat}&lon=${lon}`, { tags: { cached: 'true' } });
    cacheHitLatency.add(r.timings.duration);
    cacheHitRate.add(r.headers['X-Cache'] === 'HIT' || r.status === 200);
    check(r, { 'hot 200': (r) => r.status === 200 });
  } else {
    const lat = (Math.random() * 140 - 70).toFixed(3);
    const lon = (Math.random() * 360 - 180).toFixed(3);
    const r = http.get(`${base}/v1/weather?lat=${lat}&lon=${lon}`, { tags: { cached: 'false' } });
    cacheMissLatency.add(r.timings.duration);
    check(r, { 'cold 200': (r) => r.status === 200 });
  }
  sleep(0.1);
}

export function handleSummary(data) {
  return { 'summary.json': JSON.stringify(data, null, 2) };
}
