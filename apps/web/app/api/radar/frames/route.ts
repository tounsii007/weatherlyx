import { NextResponse } from 'next/server';

/**
 * Radar frame index for the animated time-slider.
 *
 * RainViewer publishes a small JSON manifest listing every available radar
 * frame (past observations + short-range nowcast) as `{ time, path }` pairs,
 * plus an infrared `satellite` track. The map plays these back by swapping the
 * raster source's `path` query param against
 * `/api/tiles/<precipitation|satellite>/{z}/{x}/{y}?path=…`.
 *
 * We proxy + reshape it server-side so the client gets a tiny, stable contract
 * and the response is edge-cached (the manifest only changes every ~10 min).
 *
 * Response shape:
 *   - `frames`    — precipitation radar timeline (past + nowcast). Unchanged.
 *   - `satellite` — infrared satellite timeline (observations only).
 */

export const runtime = 'edge';
export const revalidate = 60;

const RAINVIEWER_MANIFEST = 'https://api.rainviewer.com/public/weather-maps.json';

interface RvFrame {
  time: number;
  path: string;
}
interface RvManifest {
  host?: string;
  generated?: number;
  radar?: { past?: RvFrame[]; nowcast?: RvFrame[] };
  satellite?: { infrared?: RvFrame[] };
}

export interface RadarFrame {
  /** Unix seconds for this frame's valid time. */
  time: number;
  /** RainViewer path segment, e.g. `/v2/radar/1700000000`. */
  path: string;
  /** True for short-range forecast frames (rendered with a "+" affordance). */
  forecast: boolean;
}

export async function GET() {
  let manifest: RvManifest;
  try {
    const r = await fetch(RAINVIEWER_MANIFEST, {
      headers: { accept: 'application/json', 'user-agent': 'WeatherlyX/1.0 (radar)' },
      next: { revalidate: 60 },
      signal: AbortSignal.timeout(4000),
    });
    if (!r.ok) return NextResponse.json({ frames: [] }, { status: 502 });
    manifest = (await r.json()) as RvManifest;
  } catch {
    return NextResponse.json({ frames: [] }, { status: 502 });
  }

  const past = manifest.radar?.past ?? [];
  const nowcast = manifest.radar?.nowcast ?? [];
  const infrared = manifest.satellite?.infrared ?? [];
  const validRadar = (f: RvFrame): boolean =>
    typeof f?.time === 'number' && typeof f?.path === 'string' && /^\/v\d\/radar\/[a-z0-9_]+$/i.test(f.path);
  const validSat = (f: RvFrame): boolean =>
    typeof f?.time === 'number' && typeof f?.path === 'string' && /^\/v\d\/satellite\/[a-z0-9_]+$/i.test(f.path);

  const frames: RadarFrame[] = [
    ...past.filter(validRadar).map((f) => ({ time: f.time, path: f.path, forecast: false })),
    ...nowcast.filter(validRadar).map((f) => ({ time: f.time, path: f.path, forecast: true })),
  ];

  // Infrared satellite is observation-only (no nowcast), so every frame is a
  // past valid time. Reuses the same {time,path,forecast} contract as radar so
  // the client can animate it through the identical timeline machinery.
  const satellite: RadarFrame[] = infrared
    .filter(validSat)
    .map((f) => ({ time: f.time, path: f.path, forecast: false }));

  return NextResponse.json(
    { frames, satellite, generated: manifest.generated ?? 0 },
    {
      headers: {
        'cache-control': 'public, max-age=60, s-maxage=60, stale-while-revalidate=300',
      },
    },
  );
}
