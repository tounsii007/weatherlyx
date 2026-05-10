# Self-hosted hyperlocal nowcasting — architecture sketch

> Status: design only. Not implemented. Tracked in roadmap as a v1.2 differentiator.

## Why

Tomorrow.io's nowcast pricing scales hard with traffic — at ~10 req/s per supported region we'd be paying low five figures monthly. An in-house pipeline running on commodity GPUs is roughly 10× cheaper at our expected MAU, and lets us tune for our exact use case (≤ 1-min cadence, ≤ 250 m grid, ≤ 90 min horizon).

## Inputs

- **MRMS** (NOAA Multi-Radar Multi-Sensor) — public radar mosaics, 2 min cadence, 1 km native, downloadable from `https://mrms.ncep.noaa.gov/data`.
- **EUMETNET OPERA** — analogous radar mosaic for Europe (paid).
- **Open-Meteo / GFS** — short-range NWP for blending beyond the 90-minute extrapolation window.

## Pipeline

```
MRMS / OPERA tiles (every 2 min)
        │
        ▼
   [ingestor]                  ← Python service, downloads, decompresses to GRIB2/HDF5
        │
        ▼
   [extrapolator]              ← pysteps (S-PROG / STEPS), Lagrangian extrapolation
        │                         on a GPU node (≤ 30 s per region per cycle)
        ▼
   [blender]                   ← weighted mean of extrapolation + GFS, weight decays
        │                         linearly from 1.0 → 0.0 over 0–90 min
        ▼
   [tile renderer]             ← PNG/WebP tiles in our standard /api/tiles/{z}/{x}/{y}
        │
        ▼
   R2 (CDN)                    ← edge-cached, ts-suffixed paths so old tiles age out
        │
        ▼
   /api/tiles/precipitation/...   (existing route, swapped from RainViewer to us)
```

## Sizing

For Europe + North America at 250 m / 1 min:
- 2 GPU nodes (one per continent) running pysteps STEPS — ~$1.5k/mo on Hetzner.
- 4 worker pods for ingest + tile rendering — ~$200/mo.
- R2 / S3 egress: ~$300/mo at expected traffic.

vs. Tomorrow.io: $4-12k/mo at the same query volume.

## Phasing

1. **Phase A (1 month)** — MRMS-only, US coverage, RainViewer replacement. Validate latency, accuracy.
2. **Phase B (1 month)** — Add OPERA, EU coverage. Tune blend with our own forecast verification harness against ECMWF stations.
3. **Phase C (later)** — Customize per-region (tropical convection vs mid-latitude frontal patterns) using historical chip-scale verification.

## Alternatives we rejected

- **Pure Tomorrow.io** — works today, but cost curve doesn't survive 100k DAU.
- **Open-source nowcast SaaS (none mature enough yet, March 2026)** — periodic re-evaluation.
- **Diffusion model for radar** (Google MetNet-3-style) — requires too much research bandwidth for v1.

## Code-level integration

The `/api/tiles/precipitation/...` route in `apps/web/app/api/tiles` already proxies to a configurable upstream. Phase A simply switches `upstreamUrl()` for `precipitation` from RainViewer to our own R2 bucket — every other layer continues unchanged.
