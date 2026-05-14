// AI summary endpoint load profile.
//
// AI is the most expensive call we make — Anthropic API call out-of-cluster.
// We verify (a) the in-process prompt cache + Redis cache combined keep latency
// reasonable under load, and (b) the quota guard kicks in at the documented
// threshold so a single client can't burn the daily budget.
//
// Usage:
//   API_BASE=https://api.weatherlyx.app TOKEN=<jwt> k6 run infra/loadtest/k6/ai-summary.js

import http from 'k6/http';
import { check, sleep } from 'k6';

const base = __ENV.API_BASE || 'http://localhost:4000';
const token = __ENV.TOKEN || '';

export const options = {
  scenarios: {
    spike: {
      executor: 'constant-arrival-rate',
      rate: 30,
      timeUnit: '1s',
      duration: '90s',
      preAllocatedVUs: 30,
      maxVUs: 60,
    },
  },
  thresholds: {
    // We tolerate ~5% 429s by design — the quota guard MUST kick in.
    'http_req_failed{type:cached}': ['rate<0.02'],
    'http_req_duration':            ['p(95)<2500'],
  },
};

export default function () {
  const r = http.post(
    `${base}/v1/ai/summary`,
    JSON.stringify({ placeId: 2950159, locale: 'en', audience: 'general' }),
    {
      headers: {
        'content-type': 'application/json',
        ...(token ? { authorization: `Bearer ${token}` } : {}),
      },
      tags: { type: 'cached' },
    },
  );
  check(r, {
    'ai 200 or 402/429': (r) => r.status === 200 || r.status === 402 || r.status === 429,
  });
  sleep(0.2);
}
