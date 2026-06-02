// k6 smoke test — single VU, two iterations, hits the cache-warm endpoints once.
// Purpose: catch obvious deploy regressions before kicking off the full sustained run.
//
// Usage:
//   API_BASE=http://localhost:4000 k6 run infra/loadtest/k6/smoke.js
//
// The measured iterations assert against a WARM cache: `setup()` primes the
// weather + search caches first (untimed, with retries) so the timed requests
// are served from Redis/Postgres rather than a cold round-trip to the live
// Open-Meteo upstream. Without the warm-up the first `/v1/weather` call pays
// DNS + TLS + a cold provider fetch that routinely exceeds Open-Meteo's 5s
// client timeout on a fresh CI runner — surfacing as a 5xx + a ~5s p95, which
// is upstream latency, not a deploy regression. Thresholds are scoped to the
// `kind:measured` tag so only the warm requests gate the build.

import http from 'k6/http';
import { check, sleep } from 'k6';

const base = __ENV.API_BASE || 'http://localhost:4000';

const WEATHER_URL = `${base}/v1/weather?lat=36.8&lon=10.18`;
const SEARCH_URL = `${base}/v1/places/search?q=berlin&lang=en&limit=5`;
const HEALTH_URL = `${base}/v1/health`;

export const options = {
  vus: 1,
  iterations: 2,
  thresholds: {
    // Only the warm, measured requests gate the run. The untagged warm-up
    // requests in setup() (which may hit a cold upstream) are excluded.
    'http_req_failed{kind:measured}': ['rate<0.01'],
    // Generous vs the production SLO (p(95)<400 against a warm CDN) — a cache
    // hit through the full Nest stack on a shared CI runner still wants head-
    // room. Catches gross regressions without flaking on runner jitter.
    'http_req_duration{kind:measured}': ['p(95)<2000'],
  },
};

// Prime the caches before the timed run. Retries absorb a slow cold upstream
// on the first call so the smoke doesn't fail on Open-Meteo latency we don't
// control. Requests here are untagged → excluded from the thresholds above.
export function setup() {
  for (const url of [WEATHER_URL, SEARCH_URL]) {
    for (let i = 0; i < 5; i++) {
      const r = http.get(url, { timeout: '15s' });
      if (r.status === 200) break;
      sleep(2);
    }
  }
}

export default function () {
  const tag = { tags: { kind: 'measured' } };

  const r1 = http.get(WEATHER_URL, tag);
  check(r1, {
    'weather 200': (r) => r.status === 200,
    'weather has current': (r) => r.json('current') !== null,
  });

  const r2 = http.get(SEARCH_URL, tag);
  check(r2, {
    'search 200': (r) => r.status === 200,
    'search non-empty': (r) => Array.isArray(r.json()) && r.json().length > 0,
  });

  const r3 = http.get(HEALTH_URL, tag);
  check(r3, { 'health 200': (r) => r.status === 200 });

  sleep(1);
}
