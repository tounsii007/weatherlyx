import { NextResponse, type NextRequest } from 'next/server';

/**
 * Radar tile proxy.
 *
 * Browsers can't talk directly to the upstream tile providers without
 * leaking our paid API keys into the JS bundle. This route fetches the
 * tile server-side, sets generous CDN headers, and streams it back.
 *
 * Layers we support today:
 *   - precipitation (RainViewer keyless public radar)
 *   - satellite     (RainViewer keyless infrared satellite — needs a ?path=)
 *   - clouds        (OWM, requires OPENWEATHERMAP_KEY)
 *   - wind          (OWM)
 *   - temperature   (OWM)
 *
 * Defence-in-depth against SSRF:
 *   1. `ALLOWED_LAYERS` whitelist on the layer string before any URL build.
 *   2. Strict integer bounds on z/x/y (XYZ tile coords have a known finite
 *      range, z in [0, 22], x/y in [0, 2^z)).
 *   3. `upstreamUrl()` only builds URLs against hardcoded host templates.
 *   4. After the URL is built we verify the host against `ALLOWED_HOSTS`
 *      — closes the loophole where a future template typo could redirect
 *      the request elsewhere.
 *   5. `AbortSignal.timeout(4000)` so a hung upstream can't tie up edge
 *      workers indefinitely.
 */

export const runtime = 'edge';
export const dynamic = 'force-dynamic';

const ALLOWED_LAYERS = new Set(['precipitation', 'satellite', 'clouds', 'wind', 'temperature']);
const ALLOWED_HOSTS = new Set([
  'tilecache.rainviewer.com',
  'tile.openweathermap.org',
]);
const MAX_ZOOM = 22;

export async function GET(
  req: NextRequest,
  ctx: { params: Promise<{ layer: string; z: string; x: string; y: string }> },
) {
  const { layer, z, x, y } = await ctx.params;
  if (!ALLOWED_LAYERS.has(layer)) {
    return new NextResponse('unknown layer', { status: 400 });
  }
  const zn = parseTileCoord(z);
  const xn = parseTileCoord(x);
  const yn = parseTileCoord(y);
  if (zn === null || xn === null || yn === null) {
    return new NextResponse('bad coords', { status: 400 });
  }
  if (zn > MAX_ZOOM) {
    return new NextResponse('zoom out of range', { status: 400 });
  }
  const tileMax = 2 ** zn;
  if (xn >= tileMax || yn >= tileMax) {
    return new NextResponse('xy out of range for this zoom', { status: 400 });
  }

  // Optional RainViewer frame path for animated precipitation. Validated to a
  // strict shape (`/v2/radar/<id>` or `/v2/satellite/<id>`) so it can't be used
  // to redirect the upstream fetch — the host stays hardcoded either way.
  const rawPath = req.nextUrl.searchParams.get('path');
  const framePath = rawPath && /^\/v\d\/(radar|satellite)\/[a-z0-9_]+$/i.test(rawPath) ? rawPath : null;

  const upstream = upstreamUrl(layer, zn, xn, yn, framePath);
  if (!upstream) {
    return new NextResponse('layer not configured', { status: 503 });
  }

  // Belt-and-braces host check: even though upstreamUrl() only builds from
  // hardcoded templates, this catches a future regression where someone
  // forgets to validate a parameter that ends up in the host portion.
  let parsed: URL;
  try {
    parsed = new URL(upstream);
  } catch {
    return new NextResponse('bad upstream url', { status: 500 });
  }
  if (!ALLOWED_HOSTS.has(parsed.host)) {
    return new NextResponse('upstream host not in allowlist', { status: 500 });
  }
  if (parsed.protocol !== 'https:') {
    return new NextResponse('https required for upstream tiles', { status: 500 });
  }

  const r = await fetch(upstream, {
    headers: {
      accept: 'image/webp,image/png,*/*',
      'user-agent': 'WeatherlyX/1.0 (tile-proxy)',
    },
    cache: 'force-cache',
    next: { revalidate: 600 },
    signal: AbortSignal.timeout(4000),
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
      'x-tile-source': parsed.host,
    },
  });
}

function parseTileCoord(s: string): number | null {
  if (!/^\d+$/.test(s)) return null;
  const n = Number(s);
  if (!Number.isFinite(n) || n < 0 || n > 1_073_741_823) return null;
  return n;
}

function upstreamUrl(layer: string, z: number, x: number, y: number, framePath?: string | null): string | null {
  if (layer === 'precipitation') {
    // When the caller passes a frame path from /api/radar/frames we serve that
    // exact past/forecast frame (enables the time-slider animation); otherwise
    // fall back to the latest nowcast frame for a static "now" view. Guard the
    // path to the radar namespace so a satellite path can't be served here.
    const path = framePath && /^\/v\d\/radar\/[a-z0-9_]+$/i.test(framePath) ? framePath : '/v2/radar/nowcast_0';
    // color 2 = Universal Blue, options 1_1 = smooth + show-snow.
    return `https://tilecache.rainviewer.com${path}/256/${z}/${x}/${y}/2/1_1.png`;
  }
  if (layer === 'satellite') {
    // Infrared satellite has no static "now" tile — a frame path from
    // /api/radar/frames is required. Restrict it to the satellite namespace so
    // a radar path can't be smuggled onto the satellite endpoint.
    if (!framePath || !/^\/v\d\/satellite\/[a-z0-9_]+$/i.test(framePath)) return null;
    // color 0 = IR default palette, options 0_0 = no smoothing / no snow.
    return `https://tilecache.rainviewer.com${framePath}/256/${z}/${x}/${y}/0/0_0.png`;
  }
  const key = process.env.OPENWEATHERMAP_KEY;
  if (!key) return null;
  // Sanity-check the key shape so a corrupted env doesn't end up in the URL.
  if (!/^[A-Za-z0-9_-]+$/.test(key)) return null;
  const owmLayer = ({
    clouds: 'clouds_new',
    wind: 'wind_new',
    temperature: 'temp_new',
  } as Record<string, string>)[layer];
  if (!owmLayer) return null;
  return `https://tile.openweathermap.org/map/${owmLayer}/${z}/${x}/${y}.png?appid=${encodeURIComponent(key)}`;
}
