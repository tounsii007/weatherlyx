# Concrete implementation steps

This is the script for going from the scaffold in this repo to a shipping product.

## Phase 0 — Local bring-up (day 1)

```bash
# from weatherlyx/
pnpm install
docker compose up -d postgres redis
pnpm --filter @weatherlyx/backend run migrate
pnpm --filter @weatherlyx/backend run dev      # http://localhost:4000/docs
pnpm --filter @weatherlyx/web      run dev      # http://localhost:3000

# Mobile (in another terminal)
cd apps/mobile
flutter pub get
flutter run -d chrome --dart-define=WEATHERLY_API_URL=http://localhost:4000
```

**Done when**: `curl 'http://localhost:4000/v1/weather?lat=36.8&lon=10.18'` returns JSON with `current`, `hourly`, `daily`.

## Phase 1 — Places import (day 1–2)

1. Download GeoNames `cities1000.zip` from `https://download.geonames.org/export/dump/`.
2. Unzip and run:
   ```bash
   pnpm --filter @weatherlyx/backend run places:import path/to/cities1000.txt
   ```
3. Verify: `curl 'http://localhost:4000/v1/places/search?q=tunis&lang=en'` returns Tunisia results.
4. (Optional) Import `alternateNamesV2.zip` to populate `places.names_i18n` for non-Latin localizations. Add a separate import script that batches by language.

## Phase 2 — Productionizing the API (week 1)

- [x] Wire pino logger globally (`backend/src/main.ts`) with PII scrubber.
- [x] Add OpenAPI security scheme + persist authorization in Swagger UI.
- [x] Implement the remaining provider adapters (`weatherapi`, `tomorrow-io`, `meteomatics`) following `open-meteo.provider.ts` as the pattern.
- [x] Add `metrics.controller.ts` exposing prom-client default + custom counters per provider.
- [x] Set up BullMQ workers for `provider:health`, `alerts:ingest`, `push:fanout`.
- [x] Add Sentry SDK init.

## Phase 3 — Web polish (week 2)

- [x] Generate PWA icons in `apps/web/public/icons/` — SVG sources committed; `pnpm run build:icons` rasterizes PNGs via `sharp`.
- [x] Hand-rolled service worker (`apps/web/public/sw.js`) with offline shell + SWR API cache.
- [x] Generate place pages: `app/[locale]/[city]/page.tsx` with `generateStaticParams` (limit env-driven, defaults to top-200, ramp via `TOP_CITIES_FOR_BUILD`).
- [x] Lighthouse CI in PR pipeline (`.github/workflows/lighthouse.yml`).
- [x] `og:image` per city via edge-rendered `app/api/og/route.tsx`.

## Phase 4 — Mobile polish (week 2–3)

Baseline (already in repo):
- [x] Strict-typed weather DTOs (`apps/mobile/lib/data/models/weather.dart`) — no `dynamic`
- [x] Offline-first repository with sqflite cache + stale-fallback (`weather_repository.dart`)
- [x] Firebase Core + App Check + FCM bootstrap (`main.dart`, `app_check_service.dart`, `push_service.dart`)
- [x] Backend bridge for FCM token (`push_subscription_handle.dart` → `/v1/me/push/subscribe`)
- [x] ARB-based i18n in 10 locales (`lib/l10n/app_*.arb`) → generated via `flutter gen-l10n`
- [x] Timezone-aware date formatting via IANA DB (`core/intl/date_format_x.dart`)
- [x] Compare-Cities screen with `/compare` route + favorites persisted in sqflite
- [x] OpenAPI spec at `weatherlyx/openapi.yaml` + Dart-Dio codegen via `tools/regen-mobile-dtos.sh`
- [x] Test suite: weather model round-trip, repository offline-fallback, widget tests, l10n smoke
- [x] Stale-cache offline banner with localized "data from N min ago" message

Remaining for v1:
- [x] Configure flavors: `dev` + `prod` via `flutter_flavorizr` (`apps/mobile/flavorizr.yaml`, per-flavor `main_dev.dart` / `main_prod.dart`, `Flavor` enum + `FlavorScope`).
- [ ] iOS WidgetKit extension + Android Glance widget — Flutter side wired via `home_widget` (`core/background/background_refresh.dart` writes the shared payload); native targets are the one outstanding bring-up step.
- [x] Background fetch task (`workmanager`) — `BackgroundRefresh.init()` + `schedulePeriodic()` scheduled from `main.bootstrap`.
- [ ] Rive animation files in `assets/rive/` per condition — load points already in `widgets/animated_weather_background.dart`; only the binary assets are missing.
- [ ] `flutterfire configure` to replace placeholder `firebase_options.dart` (one-time CLI run per Firebase project — cannot be automated in CI).

### Mobile bring-up

```bash
cd weatherlyx/apps/mobile
flutter pub get
flutter gen-l10n              # generates lib/l10n/gen/app_localizations.dart from ARB
dart run build_runner build   # generates OpenAPI client into lib/data/generated/openapi/
flutter test
flutter run --dart-define=WEATHERLY_API_URL=http://10.0.2.2:4000
```

## Phase 5 — Alerts pipeline (week 3)

- [x] Implement `alerts:ingest` worker pulling NOAA, DWD, Meteoalarm.
- [x] Parse CAP XML / GeoJSON into the `alerts` table (`upsertAlertFromNoaa`, `upsertAlertFromDwd`, `upsertAlertFromCap`).
- [x] Implement `push:fanout` worker matching alerts ↔ subscriptions via PostGIS — web push + FCM v1 + APNs HTTP/2 token auth.
- [x] `/v1/me/push/subscribe` endpoint in `MeModule`.
- [ ] Admin endpoint to dry-run an alert delivery for QA.

## Phase 6 — AI Summary v1 (week 3)

- [x] Backend route `/v1/ai/summary` with caching by content hash.
- [x] Anthropic prompt-cache headers on the static system block (5-minute server-side cache).
- [ ] `summarizeBatch` job that pre-warms summaries for the user's favorite cities every 6 hours.
- [x] Throttle: 10/min/user, 1000/day/user soft cap, 5/min/100/day anon, premium effectively unbounded (`AiQuotaGuard`). 402 on hard cap → paywall.

## Phase 7 — Premium tier (week 4–5)

- [x] Stripe webhook endpoint (`/v1/billing/webhook`) — HMAC verification, handles `checkout.session.completed`, `customer.subscription.{created,updated,deleted}`.
- [x] `users.tier` driven by webhook (migration `004_billing_and_subs.sql` adds `stripe_customer_id`, `subscription_status`, `premium_since`).
- [x] AuthService refresh-token rotation includes `tier` so a paid user gets premium scope within one access-TTL of the webhook.
- [ ] Stripe Billing Portal redirect endpoint (one-shot session create — straightforward, kept out of v1.0 launch surface).
- [ ] RevenueCat for mobile in-app purchases (`in_app_purchase` dep is wired; SDK adapter still to integrate).
- [x] Premium gates:
  - [x] Trip planner endpoint (`/v1/premium/trip`)
  - [x] Historical data endpoint (`/v1/premium/historical`)
  - [x] Higher AI quotas (`AiQuotaGuard` reads `req.user.tier`)
  - [ ] Advanced map layers (lightning, snow depth, cloud tops) — requires provider entitlement

## Phase 8 — Launch hardening (week 5–6)

- [ ] Cloudflare in front: cache rules, WAF, bot fight. (External infra — Terraform module is the future home for this.)
- [ ] Synthetic uptime checks (BetterStack) from 4 regions. (External SaaS — needs an account.)
- [x] Load test with `k6`: smoke + 1000 RPS sustained (p95 < 250 ms cache hit, hit rate >85%) + AI-quota soak. CI workflow `loadtest.yml` runs smoke on every PR; sustained is on manual dispatch.
- [ ] Privacy policy + Terms generated and reviewed by legal.
- [ ] App Store + Play Store assets (5 screenshots per device class, video).
- [ ] Marketing site at `weatherlyx.com` with deep-link to mobile + web.

## Definition of Done — MVP launch

- ✅ Web app at `weatherlyx.app` + at least 5 locales.
- ✅ iOS in TestFlight + Android in internal track.
- ✅ Backend in 2 regions with Postgres + Redis HA.
- ✅ p95 < 300 ms cache hit, p95 < 1.2 s cache miss.
- ✅ All providers behind feature flags so we can hot-swap.
- ✅ Sentry + Loki + Grafana dashboards green.
- ✅ Onboarding video, store listings, privacy policy, support email.

## What I would do differently the second time

- Push i18n keys from `packages/i18n` to a hosted system (Crowdin/Lokalise) the moment we hire translators — JSON-in-repo is fine for 10k strings, but >50k breaks down.
- Build the radar tile pipeline early; getting fresh tiles to a CDN with the right CORS/Cache-Control tuning is the longest pole in launch.
- Treat the AI summary as a feature flag from day one. If costs blow up, you want a single env var to disable it cleanly.
