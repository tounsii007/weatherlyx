# WeatherlyX load tests

Three k6 scenarios. Run them in order from smallest to largest before each
production release:

| Scenario       | Profile                              | SLO                                                            |
| -------------- | ------------------------------------ | -------------------------------------------------------------- |
| `smoke.js`     | 1 VU × 2 iterations                  | All 200s, p95 < 400 ms                                          |
| `sustained.js` | ramp to 1000 RPS for 5 min           | p95 < 250 ms cache hit, p95 < 1.2 s cache miss, cache hit >85% |
| `ai-summary.js`| 30 RPS for 90 s                      | quota guard triggers, p95 < 2.5 s                              |

## Running locally

```bash
# Smoke against a local docker compose stack
API_BASE=http://localhost:4000 k6 run infra/loadtest/k6/smoke.js

# Sustained against staging
API_BASE=https://api.staging.weatherlyx.app k6 run infra/loadtest/k6/sustained.js
```

## Running in CI

The `release.yml` workflow runs `smoke.js` against the freshly built image before
tagging the release. Sustained runs are gated to manual dispatch on `infra/loadtest/sustained.yml`
so PRs don't burn budget on every push.

## Reading the output

`sustained.js` writes a `summary.json` with the full k6 metrics export. The
release workflow uploads it as a build artefact so post-mortem regressions can
be diffed across deploys.
