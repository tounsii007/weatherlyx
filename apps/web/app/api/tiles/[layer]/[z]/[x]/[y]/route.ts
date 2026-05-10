import { NextResponse, type NextRequest } from 'next/server';

/**
 * Radar tile proxy.
 *
 * Browsers can't talk directly to the upstream tile providers (Tomorrow.io, RainViewer,
 * OpenWeatherMap) without leaking our paid API keys into the JS bundle. This route
 * fetches the tile server-side, sets generous CDN headers, and streams it back.
 *
 * Layers we support today:
 *   - precipitation (RainViewer keyless public radar)
 *   - clouds        (OWM, requires OPENWEATHERMAP_KEY)
 *   - wind          (OWM)
 *   - temperature   (OWM)
 */

export const runtime = 'edge';
export const dynamic = 'force-dynamic';

const ALLOWED = new Set(['precipitation', 'clouds', 'wind', 'temperature']);

export async function GET(
  _req: NextRequest,
  ctx: { params: Promise<{ layer: string; z: string; x: string; y: string }> },
) {
  const { layer, z, x, y } = await ctx.params;
  if (!ALLOWED.has(layer)) {
    return new NextResponse('unknown layer', { status: 400 });
  }
  if (!isInt(z) || !isInt(x) || !isInt(y)) {
    return new NextResponse('bad coords', { status: 400 });
  }

  const upstream = upstreamUrl(layer, Number(z), Number(x), Number(y));
  if (!upstream) {
    return new NextResponse('layer not configured', { status: 503 });
  }

  const r = await fetch(upstream, {
    headers: { accept: 'image/webp,image/png,*/*' },
    // Cache aggressively at edge; tiles are addressed by content
    cache: 'force-cache',
    next: { revalidate: 600 },
  });
  if (!r.ok) {
    return new NextResponse('upstream error', { status: 502 });
  }

  const buf = await r.arrayBuffer();
  return new NextResponse(buf, {
    status: 200,
    headers: {
      'content-type': r.headers.get('content-type') ?? 'image/png',
      'cache-control': 'public, max-age=300, s-maxage=600, stale-while-revalidate=86400',
      'x-tile-source': r.headers.get('x-tile-source') ?? 'upstream',
    },
  });
}

function isInt(s: string) {
  return /^\d+$/.test(s);
}

function upstreamUrl(layer: string, z: number, x: number, y: number): string | null {
  if (layer === 'precipitation') {
    // RainViewer — public, refresh every 10 min. The /v2/coverage endpoint gives
    // the list of timestamps; for a tile route we use the latest published frame.
    // For simplicity we hardcode the "now" path; a richer integration would hit
    // /public/weather-maps.json once and cache the latest path.
    return `https://tilecache.rainviewer.com/v2/radar/nowcast_0/256/${z}/${x}/${y}/2/1_1.png`;
  }
  const key = process.env.OPENWEATHERMAP_KEY;
  if (!key) return null;
  const owmLayer = ({
    clouds: 'clouds_new',
    wind: 'wind_new',
    temperature: 'temp_new',
  } as Record<string, string>)[layer];
  if (!owmLayer) return null;
  return `https://tile.openweathermap.org/map/${owmLayer}/${z}/${x}/${y}.png?appid=${key}`;
}
