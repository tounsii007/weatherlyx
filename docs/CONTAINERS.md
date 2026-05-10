# Containers

Every server-side component runs in its own container. The mobile app does not —
it's a native iOS/Android binary that ships through the App Store / Play Store.

## Stack overview

```
                       ┌─────────────────┐
                       │  Caddy (proxy)  │   :8080 / :443 (TLS)
                       └────────┬────────┘
                                │ /v1/* + /docs → backend
                                │ everything else → web
              ┌─────────────────┴────────────────┐
              ▼                                  ▼
      ┌──────────────┐                ┌────────────────────┐
      │ web (Next 15)│                │ backend (NestJS)   │
      │  :3000       │                │  :4000             │
      └──────┬───────┘                └──────┬─────────────┘
             │                               │
             └────────► /v1/* (in-cluster) ──┘
                                             │
                       ┌─────────────────────┼──────────────────────┐
                       ▼                     ▼                      ▼
                 ┌─────────┐           ┌──────────┐         ┌─────────────────┐
                 │ Postgres│           │  Redis   │         │  3× workers     │
                 │ +PostGIS│           │  cache + │         │  - health       │
                 │  :5432  │           │  pub/sub │         │  - alerts       │
                 └─────────┘           └──────────┘         │  - push         │
                                                            └─────────────────┘
```

## Quick reference

```bash
# 1. minimal stack — just postgres + redis + backend api + web
docker compose up -d

# 2. plus workers (provider-health, alerts-ingest, push-fanout)
docker compose --profile workers up -d

# 3. plus reverse proxy on :8080 (TLS in production via Caddy auto-HTTPS)
docker compose --profile proxy up -d

# 4. all of the above, full stack
docker compose --profile workers --profile proxy up -d

# one-shot DB migration (runs and exits)
docker compose run --rm migrate

# import GeoNames (one-shot, mounts the data file)
docker compose run --rm \
  -v $PWD/data/cities1000.txt:/data/cities1000.txt:ro \
  backend node --import tsx dist/locations/import-geonames.js /data/cities1000.txt
```

## Local development with hot reload

```bash
docker compose -f docker-compose.yml -f docker-compose.dev.yml up
```

The dev override:
- mounts `./backend` and `./apps/web` into the containers
- replaces the production `node dist/main.js` with `pnpm dev`
- disables `read_only` (because Next/Nest write to `.next` / `.turbo`)
- keeps `node_modules` in named volumes so they don't fight your host

## Image catalogue

| Image | Role | Entrypoint |
|---|---|---|
| `weatherlyx-backend:local` | NestJS API + workers + migrator | `docker-entrypoint.sh` dispatches on first arg |
| `weatherlyx-web:local`     | Next.js standalone server | `node apps/web/server.js` |
| `caddy:2-alpine`           | Reverse proxy + TLS | upstream image |
| `postgis/postgis:16-3.4`   | Postgres + PostGIS    | upstream image |
| `redis:7-alpine`           | Cache + BullMQ broker | upstream image |

The backend image is reused 5 times (api, migrator, 3× workers) so the registry
only carries 2 first-party images. New worker types only need a new branch in
`backend/docker-entrypoint.sh`.

## Production hardening

Every first-party container ships with:
- Non-root user (uid 10001)
- `read_only: true` root filesystem with a small `tmpfs:/tmp`
- `cap_drop: [ALL]` and `no-new-privileges:true`
- Healthchecks tuned per-service so docker / k8s actually catches stuck pods
- Source maps enabled (`NODE_OPTIONS=--enable-source-maps`) so traces are usable
- `tini` as PID 1 in the backend so SIGTERM cleanly shuts BullMQ + Postgres pools

## Environment variables

Compose reads `.env` from the repo root. Critical ones:

| Var | Used by | Notes |
|---|---|---|
| `DATABASE_URL` / `REDIS_URL` | backend, workers | Compose overrides them with in-network names |
| `ANTHROPIC_API_KEY` | backend | Enables AI summaries; missing key → endpoint returns empty text |
| `OPENWEATHERMAP_KEY` etc. | backend | Optional; provider router degrades gracefully |
| `TRUSTED_PROXIES=cloudflare` | backend | Pin XFF allowlist when behind Cloudflare |
| `OTEL_EXPORTER_OTLP_ENDPOINT` | backend | Activate tracing; unset = no-op |
| `VAPID_PUBLIC_KEY` / `VAPID_PRIVATE_KEY` | worker-push | Web Push subscriptions |
| `PUBLIC_SITE_URL` | web | Used in OG tags + sitemap |
| `WEB_HOST` | proxy | Caddy site address; default `:8080` for local |
| `ACME_EMAIL` | proxy | Let's Encrypt registration email |

## Going to Kubernetes

Each compose service maps directly to a Helm chart we'd ship later:
- `backend` → `Deployment` (3 replicas), `Service`, `HorizontalPodAutoscaler` on CPU
- `web` → same
- `worker-*` → 3 separate `Deployment`s with replicas=1 each (BullMQ handles concurrency)
- `migrate` → `Job` template that runs once per release
- `proxy` → `Ingress` + `cert-manager`
- `postgres` → external (Neon / RDS) — no in-cluster stateful set
- `redis` → external (Upstash / Elasticache)

The image dispatch via `docker-entrypoint.sh` doesn't change — k8s sets `args: ["worker-health"]` instead of compose's `command:`.

## Mobile is not containerized

The Flutter app builds platform binaries (`.apk` / `.aab` / `.ipa`) via:
```bash
cd apps/mobile && flutter build apk
cd apps/mobile && flutter build ios
```

If you want a reproducible build environment for CI, the `cirruslabs/flutter:3.22.0`
image is the standard choice — but that's a CI concern, not a runtime container.
