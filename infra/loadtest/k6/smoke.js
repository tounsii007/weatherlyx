// k6 smoke test — single VU, two iterations, hits the cache-warm endpoints once.
// Purpose: catch obvious deploy regressions before kicking off the full sustained run.
//
// Usage:
//   API_BASE=http://localhost:4000 k6 run infra/loadtest/k6/smoke.js

import http from 'k6/http';
import { check, sleep } from 'k6';

const base = __ENV.API_BASE || 'http://localhost:4000';

export const options = {
  vus: 1,
  iterations: 2,
  thresholds: {
    'http_req_failed':   ['rate<0.01'],
    'http_req_duration': ['p(95)<400'],
  },
};

export default function () {
  const r1 = http.get(`${base}/v1/weather?lat=36.8&lon=10.18`);
  check(r1, {
    'weather 200': (r) => r.status === 200,
    'weather has current': (r) => r.json('current') !== null,
  });

  const r2 = http.get(`${base}/v1/places/search?q=berlin&lang=en&limit=5`);
  check(r2, {
    'search 200': (r) => r.status === 200,
    'search non-empty': (r) => Array.isArray(r.json()) && r.json().length > 0,
  });

  const r3 = http.get(`${base}/v1/health`);
  check(r3, { 'health 200': (r) => r.status === 200 });

  sleep(1);
}
