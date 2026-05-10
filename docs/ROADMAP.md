# WeatherlyX — Roadmap

Goal: ship something genuinely useful in 8 weeks, then layer paid features.

## Milestone 0 — Foundations (week 1)

- [ ] Monorepo skeleton, CI green, lint+type+test gates
- [ ] Postgres + PostGIS schema, GeoNames import (cities ≥1000 pop, ~140k rows)
- [ ] Redis up
- [ ] Provider abstraction interface + Open-Meteo adapter
- [ ] OpenAPI spec scaffold + Swagger UI

## MVP — Milestone 1 (weeks 2–4)

The smallest version that's worth installing.

**Backend**
- [ ] `/v1/weather` (current + hourly 48h + daily 7d) via Open-Meteo
- [ ] `/v1/places/search` (Postgres trigram + popularity ranking)
- [ ] `/v1/places/nearby` (PostGIS `ST_DWithin`)
- [ ] Redis cache with TTL matrix
- [ ] Rate limit + auth-less reads (anonymous tier)
- [ ] Health + metrics endpoints

**Web**
- [ ] Home dashboard (geolocated, current + hourly strip + 7-day grid)
- [ ] City search with debounced autocomplete
- [ ] Place detail page with shareable URL `/{locale}/{country}/{city}`
- [ ] Dark/light mode + dynamic background per condition
- [ ] PWA installable, offline shell
- [ ] 5 locales: en, de, fr, ar (RTL), es

**Mobile (Flutter)**
- [ ] Splash + onboarding (3 screens)
- [ ] Home dashboard with same data
- [ ] Search bottom sheet
- [ ] Pull-to-refresh, offline cache last view
- [ ] Geolocation + permission flow
- [ ] Light/dark
- [ ] Same 5 locales

**Quality bar**
- [ ] Lighthouse PWA: 95+
- [ ] Mobile cold start < 1.5s on mid-range Android
- [ ] API p95 < 300ms cache hit

## v1.0 — Milestone 2 (weeks 5–8)

What makes it look like a real product.

- [ ] 14-day forecast (where provider supports)
- [ ] Air Quality (AQI + pollutants), Pollen, UV
- [ ] Severe weather alerts (NOAA + DWD + Meteoalarm ingest)
- [ ] Push notifications (web push + APNs + FCM)
- [ ] Rain-starts-in-X-minutes (nowcast, where available)
- [ ] Radar map (MapLibre + tile layers: rain, clouds, wind, temp)
- [ ] Favorites + multi-city compare
- [ ] Animated weather scenes (Rive on mobile, Canvas/CSS on web)
- [ ] AI summary: "what does today's weather mean for me?"
- [ ] Mobile widgets (iOS WidgetKit, Android Glance)
- [ ] Sunrise/sunset, moon phase
- [ ] All 10 launch locales

## v1.1 — Premium (weeks 9–12)

Paywall starts here. Free tier remains generous.

- [ ] Premium subscription (Stripe + RevenueCat for mobile)
- [ ] Hyperlocal nowcast (1-min, 250m grid in supported regions)
- [ ] Historical weather (Premium) — 40+ years
- [ ] Trip planner — multi-day, multi-stop, risk score per leg
- [ ] Commuter notifications — "leave 12 min earlier, rain incoming"
- [ ] Activity advisor — running, cycling, beach, ski, flight, fishing
- [ ] Family mode — school-run window, kid-clothing tip
- [ ] Health index — pollen, AQ, UV combined
- [ ] Event weather check (paste a calendar event → forecast at venue)
- [ ] Advanced map layers (lightning, snow depth, cloud tops)
- [ ] Weather risk insurance partnership widget (affiliate)

## v1.2 — Differentiators (months 4–6)

- [ ] Personalized forecast confidence (ensemble blending across providers)
- [ ] Photo-tagged weather: snap → app reads conditions, time-lapse log
- [ ] Climate-change context layer ("today vs 30y avg")
- [ ] Apple Vision / Quest immersive forecast
- [ ] B2B API (white-label, paid tier with SLA)

## Feature priority matrix

```
              user value →
              low                   high
        ┌──────────────┬─────────────────────────┐
   high │  Trip planner│ Current+forecast        │
   eff  │  AR overlays │ Search                  │
   ort  │  Photo tags  │ Alerts + radar          │
        ├──────────────┼─────────────────────────┤
   low  │  Skins, themes│ AI summary             │
   eff  │  Achievements │ Widgets                │
   ort  │  Deep history │ Compare cities         │
        └──────────────┴─────────────────────────┘
                            ▲ start here
```

Top-right (high value, low effort) first. AI summary, widgets, compare, alerts.
