import { NextRequest } from 'next/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { GET } from './[layer]/[z]/[x]/[y]/route';

/**
 * SSRF / input-validation coverage for the radar tile proxy.
 *
 * The proxy is the one place a user-controlled string (layer, z/x/y, and the
 * optional `?path=`) is interpolated into an outbound URL, so its defences are
 * security-load-bearing:
 *   - layer must be on the allowlist
 *   - z/x/y must be non-negative integers within the tile pyramid
 *   - `?path=` must match the strict RainViewer namespace shape
 *   - satellite requires a satellite frame path; a radar path must not smuggle
 * We stub `global.fetch` so a *valid* request never hits the network, and
 * assert that *invalid* requests are rejected before any fetch happens.
 */

/** A 1x1 PNG-ish buffer is irrelevant; we only assert status + that fetch ran. */
function okImage() {
  return {
    ok: true,
    status: 200,
    headers: new Map([['content-type', 'image/png']]),
    arrayBuffer: async () => new ArrayBuffer(8),
  };
}

function stubFetchOk() {
  // Declare the `url` arg so `mock.calls[0][0]` is typed (the route always
  // passes a string URL as the first fetch argument).
  const fn = vi.fn(async (_url: string | URL | Request) => {
    const r = okImage();
    // `headers.get` is used by the route; Map.get satisfies the shape.
    return r as unknown as Response;
  });
  vi.stubGlobal('fetch', fn);
  return fn;
}

/** Build the ctx.params promise the route handler expects. */
function ctx(layer: string, z: string, x: string, y: string) {
  return { params: Promise.resolve({ layer, z, x, y }) };
}

function req(path?: string) {
  const url = path
    ? `https://wx.test/api/tiles/precipitation/3/4/2?path=${encodeURIComponent(path)}`
    : 'https://wx.test/api/tiles/precipitation/3/4/2';
  return new NextRequest(url);
}

describe('radar tile proxy — SSRF & bounds validation', () => {
  beforeEach(() => {
    delete process.env.OPENWEATHERMAP_KEY;
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('serves a precipitation tile with no path (latest nowcast frame)', async () => {
    const fetchSpy = stubFetchOk();
    const res = await GET(req(), ctx('precipitation', '3', '4', '2'));
    expect(res.status).toBe(200);
    expect(fetchSpy).toHaveBeenCalledTimes(1);
    const upstream = String(fetchSpy.mock.calls[0]![0]);
    expect(upstream).toContain('tilecache.rainviewer.com');
    expect(upstream).toContain('/v2/radar/nowcast_0/');
    expect(res.headers.get('x-tile-source')).toBe('tilecache.rainviewer.com');
  });

  it('rejects an unknown layer before any fetch', async () => {
    const fetchSpy = stubFetchOk();
    const res = await GET(req(), ctx('admin', '3', '4', '2'));
    expect(res.status).toBe(400);
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('rejects non-integer tile coordinates', async () => {
    const fetchSpy = stubFetchOk();
    const res = await GET(
      new NextRequest('https://wx.test/api/tiles/precipitation/3/x/2'),
      ctx('precipitation', '3', 'x', '2'),
    );
    expect(res.status).toBe(400);
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('rejects negative coordinates (regex requires \\d+)', async () => {
    const res = await GET(
      new NextRequest('https://wx.test/api/tiles/precipitation/3/-1/2'),
      ctx('precipitation', '3', '-1', '2'),
    );
    expect(res.status).toBe(400);
  });

  it('rejects a zoom beyond the max (22)', async () => {
    const res = await GET(
      new NextRequest('https://wx.test/api/tiles/precipitation/23/0/0'),
      ctx('precipitation', '23', '0', '0'),
    );
    expect(res.status).toBe(400);
  });

  it('rejects x/y outside the pyramid for the given zoom', async () => {
    // zoom 1 → tileMax = 2, so x=2 is out of range.
    const res = await GET(
      new NextRequest('https://wx.test/api/tiles/precipitation/1/2/0'),
      ctx('precipitation', '1', '2', '0'),
    );
    expect(res.status).toBe(400);
  });

  it('passes a valid radar frame path straight through to the upstream URL', async () => {
    const fetchSpy = stubFetchOk();
    const res = await GET(req('/v2/radar/1700000000'), ctx('precipitation', '3', '4', '2'));
    expect(res.status).toBe(200);
    expect(String(fetchSpy.mock.calls[0]![0])).toContain('/v2/radar/1700000000/');
  });

  it('ignores a malformed/SSRF-y path and falls back to the safe default', async () => {
    const fetchSpy = stubFetchOk();
    // Attempted traversal / host injection in the path param.
    await GET(req('/v2/radar/../../etc/passwd'), ctx('precipitation', '3', '4', '2'));
    const upstream = String(fetchSpy.mock.calls[0]![0]);
    // Rejected → falls back to nowcast_0; never contains the injected segment.
    expect(upstream).toContain('/v2/radar/nowcast_0/');
    expect(upstream).not.toContain('passwd');
  });

  it('does not let an absolute-URL path escape the hardcoded host', async () => {
    const fetchSpy = stubFetchOk();
    await GET(req('https://evil.example/v2/radar/1'), ctx('precipitation', '3', '4', '2'));
    const upstream = String(fetchSpy.mock.calls[0]![0]);
    expect(upstream.startsWith('https://tilecache.rainviewer.com')).toBe(true);
    expect(upstream).not.toContain('evil.example');
  });

  it('serves satellite only with a satellite frame path', async () => {
    const fetchSpy = stubFetchOk();
    const res = await GET(req('/v2/satellite/1700000000'), ctx('satellite', '3', '4', '2'));
    expect(res.status).toBe(200);
    expect(String(fetchSpy.mock.calls[0]![0])).toContain('/v2/satellite/1700000000/');
  });

  it('refuses satellite when a radar path is smuggled in (namespace guard)', async () => {
    const fetchSpy = stubFetchOk();
    const res = await GET(req('/v2/radar/1700000000'), ctx('satellite', '3', '4', '2'));
    // upstreamUrl returns null for satellite without a satellite path → 503.
    expect(res.status).toBe(503);
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('refuses satellite with no path at all', async () => {
    const res = await GET(req(), ctx('satellite', '3', '4', '2'));
    expect(res.status).toBe(503);
  });

  it('503s an OWM layer when no API key is configured', async () => {
    const res = await GET(
      new NextRequest('https://wx.test/api/tiles/clouds/3/4/2'),
      ctx('clouds', '3', '4', '2'),
    );
    expect(res.status).toBe(503);
  });

  it('builds an OWM URL with the key when configured', async () => {
    process.env.OPENWEATHERMAP_KEY = 'abc123_KEY';
    const fetchSpy = stubFetchOk();
    const res = await GET(
      new NextRequest('https://wx.test/api/tiles/temperature/3/4/2'),
      ctx('temperature', '3', '4', '2'),
    );
    expect(res.status).toBe(200);
    const upstream = String(fetchSpy.mock.calls[0]![0]);
    expect(upstream).toContain('tile.openweathermap.org');
    expect(upstream).toContain('temp_new');
    expect(upstream).toContain('appid=abc123_KEY');
  });

  it('returns 502 when the upstream tile fetch fails', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (_url: string | URL | Request) => ({ ok: false, status: 404, headers: new Map(), arrayBuffer: async () => new ArrayBuffer(0) }) as unknown as Response),
    );
    const res = await GET(req(), ctx('precipitation', '3', '4', '2'));
    expect(res.status).toBe(502);
  });
});
