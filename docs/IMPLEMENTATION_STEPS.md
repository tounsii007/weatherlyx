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

- [ ] Wire pino logger globally (`apps/backend/src/main.ts`) with PII scrubber.
- [ ] Add OpenAPI security scheme + persist authorization in Swagger UI.
- [ ] Implement the remaining provider adapters (`weatherapi`, `tomorrow-io`, `meteomatics`) following `open-meteo.provider.ts` as the pattern.
- [ ] Add `metrics.controller.ts` exposing prom-client default + custom counters per provider.
- [ ] Set up BullMQ workers for `provider:health`, `alerts:ingest`, `push:fanout`.
- [ ] Add Sentry SDK init.

## Phase 3 — Web polish (week 2)

- [ ] Generate PWA icons in `apps/web/public/icons/` (192, 512, maskable-512).
- [ ] Add a service worker via `next-pwa` or hand-rolled, with offline shell + last-good cache.
- [ ] Generate place pages: implement `app/[locale]/[city]/page.tsx` with `generateStaticParams` returning the top 20k cities by popularity.
- [ ] Add Lighthouse CI to PR pipeline; gate at scores: PWA 95+, perf 90+ on 4× CPU throttle.
- [ ] Add `<head>` `og:image` per city, generated at build time via `@vercel/og`.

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
- [ ] Configure flavors: `weatherlyx_dev`, `weatherlyx_prod` (`flutter_flavorizr`).
- [ ] iOS WidgetKit extension + Android Glance widget (current temp + condition).
- [ ] Background fetch task (`workmanager`) — refresh weather every 60 min when idle.
- [ ] Rive animation files in `assets/rive/` per condition.
- [ ] `flutterfire configure` to replace placeholder `firebase_options.dart`.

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

- [ ] Implement `alerts:ingest` worker pulling NOAA, DWD, Meteoalarm.
- [ ] Parse CAP XML / GeoJSON into the `alerts` table.
- [ ] Implement `push:fanout` worker matching alerts ↔ subscriptions via PostGIS.
- [ ] Add `/v1/me/push/subscribe` endpoint in `auth.module.ts`.
- [ ] Admin endpoint to dry-run an alert delivery for QA.

## Phase 6 — AI Summary v1 (week 3)

- [x] Backend route `/v1/ai/summary` with caching by content hash (already in scaffold).
- [ ] Add Anthropic prompt-cache headers (system + tool use static across calls).
- [ ] Add a `summarizeBatch` job that pre-warms summaries for the user's favorite cities every 6 hours.
- [ ] Throttle: 10/min/user, 1000/day/user soft cap; show paywall on hard cap.

## Phase 7 — Premium tier (week 4–5)

- [ ] Stripe billing portal + webhook endpoint.
- [ ] RevenueCat for mobile in-app purchases.
- [ ] `users.tier` driven by webhook → invalidate JWT to immediately apply.
- [ ] Premium gates:
  - Trip planner endpoint
  - Historical data endpoint
  - Advanced map layers
  - Higher AI quotas

## Phase 8 — Launch hardening (week 5–6)

- [ ] Cloudflare in front: cache rules, WAF, bot fight.
- [ ] Synthetic uptime checks (BetterStack) from 4 regions.
- [ ] Load test with `k6`: 1000 RPS sustained, p95 < 250 ms cache hit.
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
