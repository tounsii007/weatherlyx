# WeatherlyX — Architecture

## 1. System overview

```
┌──────────────────┐      ┌──────────────────┐
│  Web (Next.js)   │      │ Mobile (Flutter) │
│  PWA, RSC, edge  │      │ iOS + Android    │
└────────┬─────────┘      └────────┬─────────┘
         │ HTTPS                   │ HTTPS
         ▼                         ▼
   ┌─────────────────────────────────────────┐
   │      Edge / CDN (Cloudflare or Vercel)  │
   │      cache: place pages, static assets  │
   └────────────────────┬────────────────────┘
                        │
                        ▼
   ┌─────────────────────────────────────────┐
   │  Backend (NestJS, Fastify, multi-pod)   │
   │                                         │
   │  Modules:                               │
   │   • weather    (aggregation + AI)       │
   │   • providers  (router + adapters)      │
   │   • locations  (geo, search, autocomplete)│
   │   • alerts     (severe weather, push)   │
   │   • ai         (summary, recommendations)│
   │   • auth       (JWT, OAuth, premium)    │
   │   • cache, health, common               │
   └─────┬───────────┬───────────────┬───────┘
         │           │               │
         ▼           ▼               ▼
   ┌──────────┐ ┌──────────┐  ┌─────────────┐
   │ Postgres │ │  Redis   │  │ Provider    │
   │ +PostGIS │ │  cache   │  │ APIs (6+)   │
   │ users,   │ │  rate    │  │ Open-Meteo, │
   │ places,  │ │  pub/sub │  │ OWM, WAPI,  │
   │ history, │ │          │  │ Tomorrow,   │
   │ alerts   │ │          │  │ Meteomatics │
   └──────────┘ └──────────┘  │ NOAA/DWD    │
                              └─────────────┘
```

## 2. Request flow — "weather for Tunis"

```
1. Client GET /v1/weather?lat=36.8&lon=10.18&lang=de&units=metric
2. Edge cache check (60s for current, 300s for forecast)  → miss
3. NestJS rate-limit (token bucket, IP+user)              → ok
4. Cache lookup Redis: weather:36.80,10.18:metric:de       → miss
5. ProviderRouter.pick(lat, lon, signals)
     - signals: region=Africa, premium=false, accuracy=hi
     - winner: open-meteo (primary), weatherapi (fallback)
6. open-meteo adapter fetch (timeout 1.5s, retry 1x)
7. normalize → unified WeatherDto
8. Redis SET with TTL 600s, also async write to history table
9. AI summary worker queued (best-effort, do not block)
10. Response JSON streamed back, ETag set
```

If primary fails: router falls back. If everything fails: serve last-good cached value with `stale: true` flag.

## 3. Data model (Postgres)

```sql
-- users
users (id uuid pk, email text unique, locale text, units text,
       tier text default 'free', created_at timestamptz)

-- favorite places
favorites (user_id uuid fk, place_id bigint fk, sort int,
           pk(user_id, place_id))

-- places (GeoNames + OSM merged + custom)
places (
  id           bigint pk,
  name         text,
  ascii_name   text,
  country_code char(2),
  admin1       text,        -- state/region
  admin2       text,        -- county
  population   int,
  feature_class char(1),    -- P=populated, A=admin, T=mountain...
  feature_code text,
  geom         geography(Point, 4326),
  timezone     text,
  -- multilingual names: jsonb { "de": "Tunis", "ar": "تونس", ... }
  names_i18n   jsonb default '{}'::jsonb,
  popularity   int default 0
);
CREATE INDEX places_geom_gix ON places USING GIST (geom);
CREATE INDEX places_name_trgm ON places USING GIN (ascii_name gin_trgm_ops);
CREATE INDEX places_country ON places (country_code);

-- weather observation history (for trend + premium history feature)
weather_history (
  place_id bigint fk,
  observed_at timestamptz,
  provider text,
  payload jsonb,
  pk(place_id, observed_at, provider)
) PARTITION BY RANGE (observed_at);

-- alerts (severe weather warnings ingested from NOAA/DWD/Meteoalarm)
alerts (id uuid pk, place_id bigint fk, source text, severity text,
        starts_at timestamptz, ends_at timestamptz, headline text,
        body text, geom geography(Polygon,4326));

-- push subscriptions
push_subs (id uuid pk, user_id uuid fk, platform text,
           token text, place_id bigint, types text[]);

-- ai summaries cache (avoid re-prompting LLM)
ai_summaries (place_id bigint, locale text, hash text,
              text text, created_at timestamptz, pk(place_id, locale, hash));
```

## 4. API endpoints (REST, /v1)

| Method | Path | Purpose |
|---|---|---|
| GET | `/v1/weather` | Current + hourly + daily for lat/lon or place_id |
| GET | `/v1/forecast/hourly` | Up to 96h hourly |
| GET | `/v1/forecast/daily` | Up to 16d daily |
| GET | `/v1/radar/tiles/{z}/{x}/{y}.webp` | Radar/satellite tiles (proxied) |
| GET | `/v1/places/search?q=…&lang=de` | Autocomplete (Postgres trigram + i18n) |
| GET | `/v1/places/nearby?lat=…&lon=…` | Reverse geocode |
| GET | `/v1/places/{id}` | Place details |
| GET | `/v1/airquality` | AQI + pollutants |
| GET | `/v1/pollen` | Pollen forecast |
| GET | `/v1/uv` | UV index hourly |
| GET | `/v1/alerts` | Active severe weather alerts in viewport |
| GET | `/v1/historical?from=…&to=…` | Premium: historical observations |
| POST | `/v1/ai/summary` | KI-summary for a place + locale + audience |
| POST | `/v1/ai/plan` | "Plan my day" — outdoor recommendation |
| POST | `/v1/auth/signup` |  |
| POST | `/v1/auth/login` |  |
| POST | `/v1/me/favorites` | Add favorite |
| POST | `/v1/me/push/subscribe` | Push token |
| GET  | `/v1/health` | Liveness + provider health summary |
| GET  | `/v1/metrics` | Prometheus (internal only) |
| GET  | `/openapi.json` | OpenAPI 3.1 spec |
| GET  | `/docs` | Swagger UI |

All responses include `cache: { source, ageSeconds, stale }` for transparency.

## 5. Provider abstraction

Every provider implements:

```ts
interface WeatherProvider {
  readonly name: string;
  readonly capabilities: ProviderCapabilities; // current/hourly/daily/radar/aqi/pollen/historical
  readonly costTier: 'free' | 'low' | 'mid' | 'high';
  readonly regions?: string[]; // ISO country codes; null = global
  health(): Promise<HealthState>;
  current(q: WeatherQuery): Promise<NormalizedCurrent>;
  hourly(q: WeatherQuery, hours: number): Promise<NormalizedHourly>;
  daily(q: WeatherQuery, days: number): Promise<NormalizedDaily>;
  // optional capabilities: airQuality, pollen, alerts, radarTileUrl, historical
}
```

Adapters live in `backend/src/providers/`:
- `open-meteo.provider.ts` (default global)
- `openweathermap.provider.ts`
- `weatherapi.provider.ts`
- `tomorrow-io.provider.ts`
- `meteomatics.provider.ts`
- `dwd.provider.ts` (DE, official)
- `noaa.provider.ts` (US, official)
- `meteoalarm.provider.ts` (EU alerts)

The **ProviderRouterService** picks per-request:

```
score(provider, request) =
    (capability match? 1 : -inf)
  + (region match? +5 : 0)
  + (cost tier penalty)
  + (rolling p95 latency penalty)
  + (24h error rate penalty)
  + (cache freshness bonus)
```

The router caches its decision per (region, capability) for 60s.

## 6. Caching strategy

| Layer | TTL | Key | Stored |
|---|---|---|---|
| CDN edge | 60s | URL+lang+units | Full JSON, ETag |
| Redis (server) | 600s | `wx:{lat3,lon3}:{units}:{lang}` | Normalized payload |
| Redis (autocomplete) | 86400s | `place:q:{lang}:{prefix}` | Top 20 suggestions |
| Postgres history | ∞ (partitioned) | (place_id, observed_at) | Raw provider blob |
| Client (TanStack) | 5 min stale | per query key | Last response |
| Mobile (sqflite) | until next refresh | place_id | Offline snapshot |

Coordinates are rounded to 3 decimals (~110 m) for cache key — improves hit rate dramatically.

## 7. Background jobs

Worker pool (BullMQ on Redis):

- `ai:summary`  — generate short LLM summaries when a place is hot
- `alerts:ingest` — pull NOAA/DWD/Meteoalarm feeds every 60s
- `push:fanout` — when an alert intersects a subscribed place, send push
- `provider:health` — synthetic checks every 30s, feed router score
- `places:reindex` — nightly trigram index refresh

## 8. Mobile architecture (Flutter)

```
lib/
├─ main.dart                        — bootstrap, DI, locale, theme
├─ app/                             — root MaterialApp + GoRouter
├─ core/
│  ├─ theme/                        — light/dark, dynamic gradient theme
│  ├─ i18n/                         — flutter_intl arb files
│  ├─ router/                       — go_router config
│  └─ storage/                      — sqflite (offline cache), secure_storage
├─ data/
│  ├─ models/                       — freezed dtos mirroring backend
│  ├─ providers/                    — riverpod providers (weather, place)
│  └─ repositories/                 — apiClient + offline fallback
└─ features/
   ├─ home/                         — animated dashboard
   ├─ forecast/                     — hourly + daily timelines
   ├─ radar/                        — MapLibre + tile layers
   ├─ search/                       — autocomplete bottom sheet
   └─ settings/                     — units, language, premium

assets/
├─ rive/                            — animated weather scenes
└─ lottie/                          — fallback animations
```

State: **Riverpod 2** + **freezed** + **dio** + **drift/sqflite** for offline.

Native widgets:
- iOS: WidgetKit + AppIntents (interactive widgets, Lock Screen)
- Android: Glance Jetpack Compose widgets

## 9. Web architecture (Next.js)

App Router with parallel routes for the dashboard:

```
app/
├─ layout.tsx                       — root, font, theme, providers
├─ providers.tsx                    — TanStack, Zustand hydration
├─ globals.css                      — Tailwind + tokens
├─ [locale]/
│  ├─ page.tsx                      — home (geolocated)
│  ├─ [city]/page.tsx               — city detail (SSG + ISR)
│  ├─ radar/page.tsx                — fullscreen map
│  ├─ compare/page.tsx              — multi-city compare
│  ├─ settings/page.tsx
│  └─ premium/page.tsx
└─ api/                             — only thin proxy/edge handlers
```

Place pages (e.g. `/de/wien`, `/ar/tunis`) are **statically generated** for the top ~20k cities and **ISR-revalidated every 10 min**. The long tail uses on-demand SSR with edge cache.

## 10. Internationalization

- Source-of-truth: `packages/i18n/src/locales/*.json` (flat keys with namespacing)
- Web: `next-intl` reads from there
- Mobile: a tiny build script copies → `apps/mobile/lib/core/i18n/arb/`
- RTL: tailwind `rtl:` variant, Flutter `Directionality.of(context)`
- Place names: separate per-locale lookup from Postgres `places.names_i18n`
- Numbers/dates: Intl APIs, never hardcode formats

10 launch locales: `en`, `de`, `fr`, `ar`, `es`, `it`, `tr`, `hi`, `zh`, `pt`.

## 11. Security

- All third-party API keys live ONLY in backend env. Frontend never sees them.
- Backend issues short-lived JWTs (15 min access + 30d refresh, rotation).
- Rate limit: 60 req/min for anonymous, 600 for authenticated, 3000 premium.
- WAF on edge (Cloudflare) for path-fuzzing and bot floods.
- All user input passes through Zod (web/api) + class-validator (NestJS DTOs).
- CSP strict: `default-src 'self'`, hashed inline scripts only, Stripe domains allowlisted.
- CORS allowlist: app.weatherlyx.com, weatherlyx.com, localhost in dev only.
- Postgres: row-level security on user-owned rows.
- Secrets: SOPS-encrypted in repo, decrypted in CI via age key from CI secret store.
- Logging: PII-scrubbed (`reqId`, `userIdHash`, never raw email/IP at INFO).

## 12. Observability

- Logs: `pino` JSON → Loki
- Metrics: `prom-client` → Prometheus → Grafana
- Traces: OpenTelemetry → Tempo (or Honeycomb)
- RED dashboard per provider adapter
- Uptime: synthetic checks every 60s, multi-region

Critical SLOs:
- API p95 < 250 ms (cache hit), < 1.2 s (provider hit)
- 99.9% monthly availability for `/v1/weather`
- Push delivery < 30 s from alert ingest

## 13. Deployment

- **Backend**: Fly.io or Railway initially (multi-region near user clusters), Kubernetes later
- **Web**: Vercel (edge) or Cloudflare Pages
- **DB**: Neon Postgres or AWS RDS
- **Redis**: Upstash (serverless) or Elasticache
- **Object storage**: R2 / S3 for radar tile cache
- **CI/CD**: GitHub Actions, deploy on tag

Image promotion: build once → tag → promote dev → staging → prod.
Database migrations run as a separate job before app deploy. Always reversible.
