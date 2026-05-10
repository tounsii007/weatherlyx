# Deployment

## Environments

| Env | URL | Branch | Database | Redis |
|---|---|---|---|---|
| Local | localhost | any | docker compose | docker compose |
| Preview | `pr-{n}.preview.weatherlyx.app` | PR | shared dev pg | shared dev redis |
| Staging | `staging.weatherlyx.app` | `main` | Neon staging | Upstash staging |
| Production | `weatherlyx.app` | `release/*` tag | Neon prod | Upstash prod |

## Targets

- **Web**: Vercel (recommended) or Cloudflare Pages — both support Next.js 15 App Router and edge middleware.
- **Backend**: Fly.io (multi-region) or Railway initially. Migrate to GKE/EKS once we have multi-team contributors.
- **Database**: Neon Postgres (branchable, serverless). Read replicas in 2 regions.
- **Redis**: Upstash (serverless, region-pinned). Production has 2 replicas.
- **Object storage**: Cloudflare R2 for radar tiles (egress-free, cheap).
- **CDN**: Cloudflare in front of everything; cache rules per route.

## CI/CD pipeline

```
PR  ──▶ install ──▶ typecheck ──▶ lint ──▶ test ──▶ build ──▶ deploy preview
                                                              │
                                                              ▼
                                                          smoke test
                                                              │
main commit ──▶ migrate (staging) ──▶ deploy backend ──▶ deploy web ──▶ e2e ──▶ ✅
```

GitHub Actions concrete jobs:
- `pnpm install` with cache key from `pnpm-lock.yaml`
- `pnpm typecheck && pnpm lint && pnpm test`
- `pnpm i18n:check` — fail on key drift
- `pnpm build` (turborepo with remote cache)
- Backend: build Docker → push to GHCR → fly deploy
- Web: vercel deploy (preview or prod)
- Mobile: nightly Codemagic / EAS for iOS + Android

## Secrets

- All secrets in GitHub Actions Encrypted Secrets, scoped per environment.
- `.env.production.encrypted` (SOPS + age) is the source-of-truth for backend env vars.
- Decryption happens in CI runner; the unencrypted file never leaves the runner FS.

## Database migrations

- `backend/db/migrations/*.sql` — additive only.
- Migrator runs as a separate CI job before deploying app code.
- Never `DROP COLUMN` or `DROP TABLE` on prod without an explicit two-deploy plan:
  1. Deploy app that no longer reads/writes the column.
  2. Wait at least 1 deploy cycle.
  3. Deploy migration that drops it.

## Rollback

- Web: `vercel rollback` to previous build.
- Backend: re-deploy previous Docker tag.
- DB: every migration has an inverse `down.sql` filed alongside it. We don't auto-run down migrations on rollback — the DBA reviews first.

## Observability stack

- Logs: pino → Vector → Loki → Grafana
- Metrics: prom-client → Prometheus → Grafana
- Traces: OTel SDK → Tempo (or Honeycomb)
- Errors: Sentry (web + mobile + backend)
- Uptime: BetterStack/Pingdom on `/v1/health` from 4 regions
- RUM: Vercel Analytics + custom timing beacon

## Cost guardrails

- Anthropic AI summary calls are usage-capped per user (10/min) and per org (configurable via env).
- Provider call counts are exported as Prometheus metrics and budgeted weekly.
- Cloudflare bot fight + WAF rules trim ~50% of bot traffic before it hits us.

## Release cadence

- Backend: continuous deployment to staging on every `main` merge; promote to prod via tag (Mon/Wed/Fri).
- Web: same as backend.
- Mobile: weekly TestFlight / Play internal track. Beta to public every 2 weeks. Promote to stable every 4 weeks.

## Disaster recovery

- Database point-in-time recovery: 7 days on Neon free tier; longer on paid.
- Redis is treated as cache-only — losing it triggers 5 minutes of slower responses, no data loss.
- Provider keys: rotation playbook in `docs/runbooks/rotate-provider-keys.md`.
