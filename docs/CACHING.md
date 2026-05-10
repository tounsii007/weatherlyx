# Caching strategy

Goal: respond to >95% of `/v1/weather` requests in < 50 ms server time, while keeping freshness within the user's expectation (current ≤ 5 min, forecast ≤ 10 min).

## Layers

```
┌─────────────────────────────────────────────────────────────────┐
│  Browser / mobile client (TanStack Query, sqflite)              │
│   • staleTime 5 min, gcTime 30 min                              │
│   • background refresh on app foreground                        │
└─────────────────────────────────────────────────────────────────┘
                          │
                          ▼
┌─────────────────────────────────────────────────────────────────┐
│  CDN / edge (Cloudflare Workers / Vercel edge)                  │
│   • Cache-Control: public, s-maxage=60, stale-while-revalidate  │
│   • Vary: accept-language, x-units-temperature                  │
└─────────────────────────────────────────────────────────────────┘
                          │
                          ▼
┌─────────────────────────────────────────────────────────────────┐
│  Redis (server)                                                  │
│   • wx:{lat3}:{lon3}:{units}:{lang} → JSON, TTL 600s             │
│   • place:q:{lang}:{prefix}        → top suggestions, TTL 24h    │
│   • alerts:p:{lat2}:{lon2}         → JSON, TTL 60s               │
│   • ai:sum:{place}:{lang}:{audience}:{hash} → text, TTL 1h       │
└─────────────────────────────────────────────────────────────────┘
                          │
                          ▼
┌─────────────────────────────────────────────────────────────────┐
│  Postgres (history, partitioned monthly)                         │
└─────────────────────────────────────────────────────────────────┘
```

## TTL matrix

| Resource | Edge | Redis | Client | Note |
|---|---|---|---|---|
| current weather | 60s | 300–600s | 5min | Round coords to 3 decimals (~110m) |
| hourly forecast | 60s | 600s | 5min | Same key as current |
| daily forecast | 300s | 1800s | 10min | Less volatile |
| airquality | 60s | 900s | 10min |  |
| alerts | 30s | 60s | 30s | Push-driven invalidation |
| place autocomplete | 60s | 86400s | 1d | Entries change ~yearly |
| place by id | 86400s | 86400s | 1d | Immutable |
| AI summary | none | 3600s | 1h | Hash on inputs to dedupe |
| radar tile | 600s | n/a | 1h | R2 object storage |

## Coordinate rounding

Cache key uses lat/lon rounded to 3 decimals (~110 m at the equator). Two users on the same block share a cache entry, dramatically improving hit rate for densely populated areas.

For forecast resolution (~1km grid models), this is well within model precision.

## Stale-while-revalidate

- Edge: SWR window 60s on top of 60s s-maxage → users see ≤ 120s stale data while we refresh.
- Backend: when a Redis lookup is older than 80% of TTL, the response is returned but a background refresh is queued. Implemented via a dedicated `refreshAhead` worker reading a Redis stream.

## Stale-if-error

If all providers fail (rare but possible during regional outages), Redis returns the last-good payload with `meta.stale: true` and `meta.ageSeconds` set. The client renders a small banner instead of an error.

## Cache busting

- Units / locale change: change cache key (already part of it). No invalidation needed.
- Provider outage: ProviderRouter caches its decision for 60s; new failures shorten that automatically.
- Manual: `redis-cli del wx:*` is safe — first request rebuilds the cache.

## Why not Postgres for hot reads?

Postgres is durable; Redis is for hot, ephemeral, per-coordinate JSON blobs. Keeping forecast data out of Postgres also avoids index pressure and lets us partition history cleanly.

## Push-driven invalidation

When the alerts ingestor inserts a new severe alert intersecting a populated place, it publishes to Redis channel `alerts:invalidate` with the affected lat/lon bbox. The cache layer subscribes and DELs matching keys so the next request always sees fresh data.
