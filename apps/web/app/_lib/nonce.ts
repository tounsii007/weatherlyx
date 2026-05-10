import { headers } from 'next/headers';

/**
 * Read the per-request CSP nonce that middleware.ts mints.
 *
 * Use this anywhere you need to pass `nonce={...}` to inline `<Script>` or `<style>`
 * tags. With Trusted Types enforced in production, scripts without this nonce will
 * be rejected by the browser.
 */
export async function getNonce(): Promise<string> {
  const h = await headers();
  return h.get('x-weatherlyx-nonce') ?? '';
}

/** Read edge-geo hints if present. Used by `app/[locale]/page.tsx` to skip the
 *  browser geolocation prompt on first paint. */
export async function getEdgeGeo() {
  const h = await headers();
  const lat = h.get('x-weatherlyx-geo-lat');
  const lon = h.get('x-weatherlyx-geo-lon');
  const country = h.get('x-weatherlyx-geo-country');
  const timezone = h.get('x-weatherlyx-tz');
  if (!lat || !lon) return null;
  return {
    lat: Number(lat),
    lon: Number(lon),
    country,
    timezone,
  };
}
