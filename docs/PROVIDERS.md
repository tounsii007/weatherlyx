# Provider abstraction

## Why multiple providers

1. **Resilience** — if one API is down, we fall back without user impact.
2. **Quality** — regional providers (DWD, NOAA) often beat global APIs in their home area.
3. **Capability mix** — only some providers offer hyperlocal nowcast, pollen, lightning.
4. **Cost control** — push routine traffic to free Open-Meteo, route premium tiers to paid APIs.

## Adapter contract

Every adapter implements `WeatherProvider` (see `backend/src/providers/provider.interface.ts`) and exposes:

```ts
readonly name: string;
readonly capabilities: ProviderCapabilities;
readonly costTier: 'free' | 'low' | 'mid' | 'high';
readonly regions: string[] | null;       // ISO country codes; null = global

health(): Promise<HealthState>;          // p95, error rate, ok
weather(q: WeatherQuery): Promise<NormalizedWeather>;
airQuality?(q): Promise<AirQuality>;
alerts?(q):     Promise<WeatherAlert[]>;
radarTileUrl?(layer): Promise<string>;
```

## Normalization rules

The output of `weather()` always conforms to `packages/shared/src/types/weather.ts`. The mapping rules each adapter follows:

- Temperatures → °C, wind → km/h, precip → mm, pressure → hPa. Unit conversion happens later, only at the response edge.
- Times → ISO-8601 in UTC.
- Conditions → canonical `WeatherConditionCode` enum. Each provider has a code-to-condition table; never a free-text mapping.
- Missing fields → `null`. Never invent a default.
- Wind direction → `{ degrees, cardinal }`. Cardinal is recomputed from degrees in `degreesToCardinal()` so we never trust upstream string casing.

## Router algorithm

`ProviderRouterService.pickProviders` scores every healthy provider for a request:

```
score(p, q) =
    capability_match    // -∞ if missing required cap
  + region_bonus(5 if p.regions covers q.country, 0 if global, 0 if mismatch)
  + cost_penalty(0|-0.5|-1.5|-3)
  + latency_penalty(-min(3, p95/500))
  + error_penalty(-errorRate * 4)
```

The top scorer is `primary`; the rest become `fallbacks` in score order.
The decision is cached per `(country, capability)` for 60s — we don't want to thrash on a freshly-degraded provider.

## Ladder for current providers

| Provider | Cost | Region focus | Strengths | Weaknesses |
|---|---|---|---|---|
| **Open-Meteo** | free | global | Many models, AQ, pollen, no key | Some regions less calibrated |
| **OpenWeatherMap** | low | global | Mature, alerts, broad client base | One-call rate limits, accuracy mixed |
| **WeatherAPI.com** | low | global | Strong free tier, alerts | Less detailed than premium |
| **Tomorrow.io** | mid | global | Hyperlocal nowcast, lightning | Cost at scale |
| **Meteomatics** | high | global | Highest accuracy, ECMWF direct | Expensive |
| **DWD** | free | DE | Authoritative for Germany | DE-only |
| **NOAA** | free | US | Authoritative for US | US-only |
| **Meteoalarm** | free | EU | Severe weather alerts | Alerts only |

## Adding a new provider

1. Create `backend/src/providers/{name}.provider.ts` extending `WeatherProvider`.
2. Map upstream fields to the canonical schema; add a code mapper if needed.
3. Register in `providers.module.ts`.
4. Add a smoke test in `backend/test/providers/{name}.spec.ts` that hits the live API once with a known fixture.
5. Run `pnpm dev` and verify the new provider shows up in `/v1/health`.

## Failure modes & fallback

- Network timeout (default 5s): retry once, then fall to next provider.
- 429 rate limit: cool down provider for 60s in router cache; do not retry same provider.
- Schema mismatch: log + skip; don't attempt to "guess" missing fields.
- All providers down: serve last-good Redis cache with `meta.stale: true`.

## Synthetic monitoring

A lightweight cron (`provider:health` BullMQ job) calls each provider every 30s with a fixed canary point (London, Tunis, Tokyo, Sydney). Results feed back into the rolling p95 and error rate used by the router.
