# WeatherlyX

A globally-competitive, modern weather product. Web + iOS + Android from a single monorepo,
backed by a multi-provider weather aggregation API and worldwide place search.

> Mission: feel like Apple Weather × Windy × AccuWeather, but lighter, faster, and more useful.

## Repo layout

```
weatherlyx/
├─ apps/
│  ├─ web/              Next.js 15 (App Router, RSC, PWA, standalone build)
│  └─ mobile/           Flutter 3 (iOS + Android, widgets, FCM, App Check)
├─ packages/
│  ├─ shared/           TS types, units, constants — used by web + backend
│  ├─ ui/               React components (web + future RN bridge)
│  ├─ api/              Typed REST client + TanStack Query hooks
│  ├─ i18n/             Translation source-of-truth (10 languages, RTL-aware)
│  └─ config/           Shared ESLint / TS / Tailwind / Prettier configs
├─ backend/             NestJS API (provider router, locations, cache, AI, alerts,
│                       auth + refresh rotation, BullMQ workers, OTel, Prom metrics)
├─ infra/
│  ├─ docker/           Caddy reverse proxy
│  ├─ observability/    Prometheus / Loki / Tempo / Grafana provisioning
│  └─ k8s/              Helm umbrella chart (backend + web + 3× workers + ingress)
├─ openapi.yaml         REST spec — generates Dart client for mobile
└─ docs/                ARCHITECTURE.md, CONTAINERS.md, NOWCAST.md, …
```

## Quick start — containers

```bash
# 1. minimal stack: postgres + redis + migrate + backend api + web
docker compose up -d

# 2. plus 3× BullMQ workers (provider-health, alerts-ingest, push-fanout)
docker compose --profile workers up -d

# 3. plus reverse proxy on :8080 (auto-TLS in prod via Caddy ACME)
docker compose --profile workers --profile proxy up -d

# 4. plus observability (Prometheus + Grafana + Loki + Tempo + OTel collector)
docker compose -f docker-compose.yml -f docker-compose.observability.yml \
               --profile observability up -d

# hot-reload dev
docker compose -f docker-compose.yml -f docker-compose.dev.yml up
```

Grafana is on `http://localhost:3001` (anon viewer, admin/weatherlyx).
Swagger is at `http://localhost:4000/docs`. Web on `:3000`. Proxy on `:8080`.

## Quick start — local node + flutter

```bash
pnpm install
docker compose up -d postgres redis
pnpm --filter @weatherlyx/backend run migrate
pnpm dev                           # web :3000, backend :4000 in parallel

cd apps/mobile && flutter pub get && flutter gen-l10n
dart run build_runner build
flutter run --dart-define=WEATHERLY_API_URL=http://10.0.2.2:4000
```

## Production deployment (Kubernetes)

```bash
# Build + push images (CI does this automatically on tags)
docker buildx build --platform linux/amd64,linux/arm64 \
  -f backend/Dockerfile -t ghcr.io/<owner>/weatherlyx-backend:v0.1.0 . --push
docker buildx build --platform linux/amd64,linux/arm64 \
  -f apps/web/Dockerfile  -t ghcr.io/<owner>/weatherlyx-web:v0.1.0     . --push

# Apply
kubectl create secret generic weatherlyx-secrets --from-env-file=.env
helm upgrade --install weatherlyx ./infra/k8s/weatherlyx \
  --namespace weatherlyx --create-namespace \
  --set global.imageTag=v0.1.0 \
  -f ./infra/k8s/weatherlyx/values.yaml
```

The migrate Job runs as a pre-install/pre-upgrade Helm hook, so the schema is current before the API pods accept traffic.

## CI/CD

| Workflow | Trigger | What it does |
|---|---|---|
| `ci.yml`        | push, PR | install / typecheck / lint / test / build, multi-arch images, Trivy scan, compose smoke |
| `release.yml`   | tag `v*` | publish versioned + semver image tags, cosign-sign with keyless OIDC, GitHub release notes |
| `lighthouse.yml`| PR (web) | Lighthouse CI gates perf 90+, a11y 95+, BP 95+, SEO 95+ |
| `e2e.yml`       | PR       | Playwright suite — smoke + CSP nonce + hreflang + axe a11y on mobile-chrome + desktop-firefox |

## Documentation

- [Architecture](docs/ARCHITECTURE.md) — system design, data flow, scaling
- [Roadmap](docs/ROADMAP.md) — MVP → v1 → Premium feature ladder
- [Providers](docs/PROVIDERS.md) — adapter contract, router scoring, blending
- [Caching](docs/CACHING.md) — Redis layers + TTL matrix
- [Containers](docs/CONTAINERS.md) — image catalogue, compose profiles, k8s migration
- [Nowcast](docs/NOWCAST.md) — self-hosted MRMS + pysteps design (v1.2)
- [Security](docs/SECURITY.md) — threat model, key handling, rate limits
- [Deployment](docs/DEPLOYMENT.md) — environments, CI/CD, observability
- [Design system](docs/DESIGN.md) — tokens, motion, glassmorphism guide
- [API examples](docs/API_EXAMPLES.md) — curlable endpoints
- [Implementation steps](docs/IMPLEMENTATION_STEPS.md) — phase-by-phase checklist

## Stack at a glance

| Concern | Choice | Why |
|---|---|---|
| Mobile | Flutter | 120 fps custom-paint weather FX, native widgets, single codebase iOS+Android |
| Web | Next.js 15 (App Router + RSC) | Streaming SSR for global city pages, edge-cacheable, native PWA |
| Backend | NestJS + Fastify | Shared types with web, fast I/O, clean DI for 6+ provider adapters |
| State | Zustand + TanStack Query | Server-state cache + minimal UI store, no Redux boilerplate |
| Maps | MapLibre GL | Open-source, no vendor token, identical API across web + Flutter |
| DB | Postgres 16 + PostGIS | Geo-NN search, JSONB for provider blobs, fulltext for place names |
| Cache | Redis 7 | Hot weather cache, rate-limit buckets, BullMQ broker, pub/sub for push fan-out |
| Tracing | OpenTelemetry → Tempo | Provider-scoped spans, fallback chain visible in trace view |
| Logs | Pino → Loki | JSON with PII redact list |
| Metrics | prom-client → Prometheus → Grafana | RED + provider health + AI cache hit rate dashboards |
| Errors | Sentry | Per-platform SDKs (Nest + Next.js), sensitive-header scrubbing |
| Images | Multi-arch Docker (amd64/arm64) | Single image per role, dispatched via entrypoint |
| Reverse proxy | Caddy | Auto-HTTPS in prod, in-cluster trust on private CIDR |
| K8s | Helm umbrella | Backend + web + workers + ingress, pre-install migrate hook |

## License

Source-available under the WeatherlyX Source License (see `LICENSE`). Production use requires a commercial agreement.
