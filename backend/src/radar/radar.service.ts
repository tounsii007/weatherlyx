import { Injectable, Logger } from '@nestjs/common';

import { RedisService } from '../cache/redis.service.js';

/**
 * Radar service — the secure server-side half of the map/radar feature.
 *
 * The mobile app can't ship the OpenWeatherMap key (it would be trivially
 * extractable from the binary), and even the keyless RainViewer endpoints are
 * cleaner to consume through one stable, cached contract. So both the frame
 * manifest and every tile are proxied here:
 *
 *   - {@link frames} fetches RainViewer's `weather-maps.json`, reshapes it to a
 *     tiny `{ host, radar, nowcast, satellite }` contract (mirroring the web
 *     `/api/radar/frames` route) and caches it in Redis for ~60s — the manifest
 *     only rolls forward every ~10 min, so this collapses a burst of app opens
 *     onto a single upstream call.
 *   - {@link tileUrl} builds a fully-validated upstream tile URL behind several
 *     layers of SSRF defence (see below), and {@link fetchTile} streams the
 *     bytes. The OWM key never leaves the server.
 *
 * Defence-in-depth against SSRF (mirrors apps/web/app/api/tiles/.../route.ts):
 *   1. `ALLOWED_LAYERS` whitelist on the layer string before any URL build.
 *   2. Strict integer bounds on z/x/y (z in [0, 22], x/y in [0, 2^z)).
 *   3. URLs are only ever built against hardcoded host templates.
 *   4. The `?path=` segment for animated RainViewer layers is validated to a
 *      strict per-namespace shape so it can't redirect the upstream fetch.
 *   5. The caller (controller) re-checks the built URL's host against
 *      `ALLOWED_HOSTS` + enforces https — closing the loophole where a future
 *      template typo could redirect the request elsewhere.
 *   6. `AbortSignal.timeout(...)` so a hung upstream can't tie up the worker.
 */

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

/** A single timeline frame in the reshaped contract we hand to clients. */
export interface RadarFrame {
  /** Unix seconds for this frame's valid time. */
  time: number;
  /** RainViewer path segment, e.g. `/v2/radar/1700000000`. */
  path: string;
}

/**
 * Reshaped manifest. `radar` = past observations, `nowcast` = short-range
 * forecast, `satellite` = infrared observations. `host` is the RainViewer tile
 * CDN base (informational — clients fetch tiles through our proxy, not direct).
 */
export interface RadarFramesResponse {
  host: string;
  generated: number;
  radar: RadarFrame[];
  nowcast: RadarFrame[];
  satellite: RadarFrame[];
}

export const RADAR_LAYERS = ['precipitation', 'satellite', 'clouds', 'wind', 'temperature'] as const;
export type RadarLayer = (typeof RADAR_LAYERS)[number];

const ALLOWED_LAYERS = new Set<string>(RADAR_LAYERS);
const ALLOWED_HOSTS = new Set(['tilecache.rainviewer.com', 'tile.openweathermap.org']);
const MAX_ZOOM = 22;
const RAINVIEWER_MANIFEST = 'https://api.rainviewer.com/public/weather-maps.json';
const DEFAULT_HOST = 'https://tilecache.rainviewer.com';

/** OWM raster layer slugs for the static (no time dimension) overlays. */
const OWM_LAYER_SLUG: Record<string, string> = {
  clouds: 'clouds_new',
  wind: 'wind_new',
  temperature: 'temp_new',
};

export interface FetchedTile {
  body: Buffer;
  contentType: string;
}

@Injectable()
export class RadarService {
  private readonly log = new Logger(RadarService.name);

  constructor(private readonly redis: RedisService) {}

  isAllowedLayer(layer: string): layer is RadarLayer {
    return ALLOWED_LAYERS.has(layer);
  }

  isAllowedHost(host: string): boolean {
    return ALLOWED_HOSTS.has(host);
  }

  /**
   * Fetch + cache the RainViewer manifest, reshaped to our stable contract.
   * Returns an empty (but well-formed) response on upstream failure so the
   * client renders an empty timeline rather than erroring.
   */
  async frames(): Promise<RadarFramesResponse> {
    const cacheKey = 'radar:frames';
    const cached = await this.redis.get<RadarFramesResponse>(cacheKey);
    if (cached) return cached;

    let manifest: RvManifest;
    try {
      const r = await fetch(RAINVIEWER_MANIFEST, {
        headers: { accept: 'application/json', 'user-agent': 'WeatherlyX/1.0 (radar)' },
        signal: AbortSignal.timeout(4000),
      });
      if (!r.ok) throw new Error(`rainviewer manifest ${r.status}`);
      manifest = (await r.json()) as RvManifest;
    } catch (e) {
      this.log.debug(`radar manifest fetch failed: ${(e as Error).message}`);
      return { host: DEFAULT_HOST, generated: 0, radar: [], nowcast: [], satellite: [] };
    }

    const out: RadarFramesResponse = {
      host: typeof manifest.host === 'string' ? manifest.host : DEFAULT_HOST,
      generated: typeof manifest.generated === 'number' ? manifest.generated : 0,
      radar: (manifest.radar?.past ?? []).filter(isRadarFrame).map(toFrame),
      nowcast: (manifest.radar?.nowcast ?? []).filter(isRadarFrame).map(toFrame),
      satellite: (manifest.satellite?.infrared ?? []).filter(isSatFrame).map(toFrame),
    };

    // ~60s TTL: the manifest only rolls forward every ~10 min, but a short TTL
    // keeps the "now" frame fresh while still collapsing app-open bursts.
    await this.redis.set(cacheKey, out, 60);
    return out;
  }

  /**
   * Parse + range-check a single XYZ tile coordinate. Returns null on anything
   * that isn't a plain non-negative integer within the addressable range.
   */
  parseTileCoord(s: string): number | null {
    if (!/^\d+$/.test(s)) return null;
    const n = Number(s);
    if (!Number.isFinite(n) || n < 0 || n > 1_073_741_823) return null;
    return n;
  }

  /**
   * Build a validated upstream tile URL for the layer + coordinates, or null if
   * the request can't be satisfied (bad coords, layer not configured, missing
   * key, or — for satellite — a missing/invalid frame path).
   *
   * `rawPath` is the optional RainViewer frame path from {@link frames}; it is
   * validated per-namespace (radar vs satellite) so it can never redirect the
   * upstream fetch off the hardcoded host.
   */
  tileUrl(layer: RadarLayer, z: number, x: number, y: number, rawPath?: string | null): string | null {
    if (z > MAX_ZOOM) return null;
    const tileMax = 2 ** z;
    if (x >= tileMax || y >= tileMax) return null;

    const framePath =
      rawPath && /^\/v\d\/(radar|satellite)\/[a-z0-9_]+$/i.test(rawPath) ? rawPath : null;

    if (layer === 'precipitation') {
      // With a frame path we serve that exact past/forecast frame (enables the
      // time-slider); otherwise fall back to the latest nowcast for a static
      // "now" view. Guard to the radar namespace so a satellite path can't be
      // served here.
      const path =
        framePath && /^\/v\d\/radar\/[a-z0-9_]+$/i.test(framePath) ? framePath : '/v2/radar/nowcast_0';
      // color 2 = Universal Blue, options 1_1 = smooth + show-snow.
      return `https://tilecache.rainviewer.com${path}/256/${z}/${x}/${y}/2/1_1.png`;
    }

    if (layer === 'satellite') {
      // Infrared satellite has no static "now" tile — a satellite-namespace
      // frame path is required. Restrict it so a radar path can't be smuggled
      // onto the satellite endpoint.
      if (!framePath || !/^\/v\d\/satellite\/[a-z0-9_]+$/i.test(framePath)) return null;
      // color 0 = IR default palette, options 0_0 = no smoothing / no snow.
      return `https://tilecache.rainviewer.com${framePath}/256/${z}/${x}/${y}/0/0_0.png`;
    }

    // OWM layers (clouds / wind / temperature) — key stays server-side.
    const key = process.env['OPENWEATHERMAP_KEY'];
    if (!key) return null;
    // Sanity-check the key shape so a corrupted env can't end up in the URL.
    if (!/^[A-Za-z0-9_-]+$/.test(key)) return null;
    const slug = OWM_LAYER_SLUG[layer];
    if (!slug) return null;
    return `https://tile.openweathermap.org/map/${slug}/${z}/${x}/${y}.png?appid=${encodeURIComponent(key)}`;
  }

  /** Fetch the tile bytes from a pre-validated upstream URL. */
  async fetchTile(url: string): Promise<FetchedTile | null> {
    try {
      const r = await fetch(url, {
        headers: {
          accept: 'image/webp,image/png,*/*',
          'user-agent': 'WeatherlyX/1.0 (tile-proxy)',
        },
        signal: AbortSignal.timeout(4000),
      });
      if (!r.ok) {
        this.log.debug(`tile upstream ${r.status}`);
        return null;
      }
      const body = Buffer.from(await r.arrayBuffer());
      return { body, contentType: r.headers.get('content-type') ?? 'image/png' };
    } catch (e) {
      this.log.debug(`tile fetch failed: ${(e as Error).message}`);
      return null;
    }
  }
}

function isRadarFrame(f: RvFrame): boolean {
  return (
    typeof f?.time === 'number' &&
    typeof f?.path === 'string' &&
    /^\/v\d\/radar\/[a-z0-9_]+$/i.test(f.path)
  );
}

function isSatFrame(f: RvFrame): boolean {
  return (
    typeof f?.time === 'number' &&
    typeof f?.path === 'string' &&
    /^\/v\d\/satellite\/[a-z0-9_]+$/i.test(f.path)
  );
}

function toFrame(f: RvFrame): RadarFrame {
  return { time: f.time, path: f.path };
}
