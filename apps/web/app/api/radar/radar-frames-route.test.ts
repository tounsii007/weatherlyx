import { afterEach, describe, expect, it, vi } from 'vitest';

import { GET } from './frames/route';

/**
 * Coverage for the radar frame-index proxy. It pulls RainViewer's manifest,
 * filters frames to a strict `/vN/(radar|satellite)/<id>` shape (defence
 * against a poisoned upstream injecting odd paths), tags forecast vs past, and
 * reshapes to a tiny `{ frames, satellite }` contract. `global.fetch` is
 * stubbed so no network call leaves the test.
 */

function stubManifest(payload: unknown, ok = true, status = 200) {
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => ({ ok, status, json: async () => payload }) as unknown as Response),
  );
}

const goodManifest = {
  generated: 1700000123,
  radar: {
    past: [
      { time: 1700000000, path: '/v2/radar/1700000000' },
      { time: 1700000600, path: '/v2/radar/1700000600' },
    ],
    nowcast: [{ time: 1700001200, path: '/v2/radar/nowcast_1' }],
  },
  satellite: {
    infrared: [{ time: 1700000000, path: '/v2/satellite/1700000000' }],
  },
};

describe('radar frames index', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('returns past+nowcast radar frames with forecast flags', async () => {
    stubManifest(goodManifest);
    const res = await GET();
    expect(res.status).toBe(200);
    const body = (await res.json()) as { frames: { path: string; forecast: boolean }[]; satellite: unknown[]; generated: number };

    expect(body.frames).toHaveLength(3);
    expect(body.frames.filter((f) => f.forecast)).toHaveLength(1);
    expect(body.frames.filter((f) => !f.forecast)).toHaveLength(2);
    expect(body.generated).toBe(1700000123);
  });

  it('exposes the satellite timeline separately, all non-forecast', async () => {
    stubManifest(goodManifest);
    const res = await GET();
    const body = (await res.json()) as { satellite: { path: string; forecast: boolean }[] };
    expect(body.satellite).toHaveLength(1);
    expect(body.satellite[0]!.path).toBe('/v2/satellite/1700000000');
    expect(body.satellite[0]!.forecast).toBe(false);
  });

  it('filters out frames whose path does not match the strict shape', async () => {
    stubManifest({
      generated: 1,
      radar: {
        past: [
          { time: 1, path: '/v2/radar/ok_1' },
          { time: 2, path: '/v2/radar/../escape' }, // traversal → dropped
          { time: 3, path: 'http://evil/v2/radar/1' }, // absolute → dropped
          { time: 4, path: '/v2/satellite/1' }, // wrong namespace for radar → dropped
        ],
        nowcast: [],
      },
    });
    const res = await GET();
    const body = (await res.json()) as { frames: { path: string }[] };
    expect(body.frames).toHaveLength(1);
    expect(body.frames[0]!.path).toBe('/v2/radar/ok_1');
  });

  it('drops frames with a non-numeric time', async () => {
    stubManifest({
      radar: { past: [{ time: 'soon', path: '/v2/radar/1' }], nowcast: [] },
    });
    const res = await GET();
    const body = (await res.json()) as { frames: unknown[] };
    expect(body.frames).toHaveLength(0);
  });

  it('tolerates a manifest missing radar/satellite blocks', async () => {
    stubManifest({ generated: 5 });
    const res = await GET();
    const body = (await res.json()) as { frames: unknown[]; satellite: unknown[] };
    expect(body.frames).toEqual([]);
    expect(body.satellite).toEqual([]);
  });

  it('returns 502 when the upstream manifest fetch is not ok', async () => {
    stubManifest({}, false, 500);
    const res = await GET();
    expect(res.status).toBe(502);
  });

  it('returns 502 (empty frames) when the fetch throws', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        throw new Error('network');
      }),
    );
    const res = await GET();
    expect(res.status).toBe(502);
    const body = (await res.json()) as { frames: unknown[] };
    expect(body.frames).toEqual([]);
  });

  it('sets an edge-cache control header on success', async () => {
    stubManifest(goodManifest);
    const res = await GET();
    expect(res.headers.get('cache-control')).toContain('s-maxage=60');
  });
});
