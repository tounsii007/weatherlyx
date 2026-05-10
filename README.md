# WeatherlyX

A globally-competitive, modern weather product. Web + iOS + Android from a single monorepo,
backed by a multi-provider weather aggregation API and worldwide place search.

> Mission: feel like Apple Weather × Windy × AccuWeather, but lighter, faster, and more useful.

## Repo layout

```
weatherlyx/
├─ apps/
│  ├─ web/              Next.js 15 (App Router, RSC, PWA)
│  └─ mobile/           Flutter 3 (iOS + Android, widgets)
├─ packages/
│  ├─ shared/           TS types, units, constants — used by web + backend
│  ├─ ui/               Headless React components (web + future RN)
│  ├─ api/              Typed REST client + TanStack Query hooks
│  ├─ i18n/             Translation source-of-truth (10 languages, RTL-aware)
│  └─ config/           Shared ESLint / TS / Tailwind / Prettier configs
├─ backend/             NestJS API (provider router, location, cache, AI, alerts)
├─ infra/
│  ├─ docker/           Dockerfiles per service
│  ├─ k8s/              Helm charts (later)
│  └─ terraform/        Cloud infra (later)
└─ docs/                ARCHITECTURE.md, ROADMAP.md, ADRs
```

## Quick start

Prereqs: Node 20+, pnpm 9, Flutter 3.22+, Docker, Postgres 16 + PostGIS, Redis 7.

```bash
# install JS deps
pnpm install

# bring up postgres + redis + backend
docker compose up -d postgres redis
pnpm --filter @weatherlyx/backend run migrate
pnpm --filter @weatherlyx/backend run dev          # http://localhost:4000

# web
pnpm --filter @weatherlyx/web run dev               # http://localhost:3000

# mobile
cd apps/mobile && flutter pub get && flutter run
```

## Documentation

- [Architecture](docs/ARCHITECTURE.md) — system design, data flow, scaling
- [Roadmap](docs/ROADMAP.md) — MVP → v1 → Premium feature ladder
- [Provider abstraction](docs/PROVIDERS.md) — how the weather provider router picks
- [Caching strategy](docs/CACHING.md) — Redis layers + TTL matrix
- [Security](docs/SECURITY.md) — threat model, key handling, rate limits
- [Deployment](docs/DEPLOYMENT.md) — environments, CI/CD, observability
- [Design system](docs/DESIGN.md) — tokens, motion, glassmorphism guide

## Why this stack

| Concern | Choice | Why |
|---|---|---|
| Mobile | Flutter | 120 fps custom-paint weather FX, native widgets, single codebase iOS+Android |
| Web | Next.js 15 (App Router + RSC) | Streaming SSR for global city pages, edge-cacheable, native PWA |
| Backend | NestJS + Fastify | Shared types with web, fast I/O, clean DI for 6+ provider adapters |
| State | Zustand + TanStack Query | Server-state cache + minimal UI store, no Redux boilerplate |
| Maps | MapLibre GL (web + Flutter plugin) | Open-source, no vendor token, identical API across platforms |
| DB | Postgres 16 + PostGIS | Geo-NN search, JSONB for provider blobs, fulltext for place names |
| Cache | Redis 7 | Hot weather cache, rate-limit buckets, pub/sub for push-trigger fan-out |

## License

Source-available under the WeatherlyX Source License (see `LICENSE`). Production use requires a commercial agreement.
