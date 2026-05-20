import { SUPPORTED_LOCALES, DEFAULT_LOCALE } from '@weatherlyx/shared';
import { NextResponse, type NextRequest } from 'next/server';
import createIntlMiddleware from 'next-intl/middleware';

const intl = createIntlMiddleware({
  locales: [...SUPPORTED_LOCALES],
  defaultLocale: DEFAULT_LOCALE,
  localeDetection: true,
  localePrefix: 'always',
});

/**
 * Edge middleware does three jobs in one pass:
 *
 *   1. next-intl locale negotiation + URL prefixing
 *   2. CSP nonce minting per-request — replaces the previous `'unsafe-inline'` CSP
 *      with a strict nonce-based policy plus Trusted Types so any DOM-XSS sink that
 *      doesn't go through `trustedTypes.createPolicy` is rejected by the browser.
 *   3. Edge-geolocation hints — Cloudflare and Vercel populate cf-/x-vercel- headers
 *      with country + IATA + lat/lon. We forward those to the app under predictable
 *      `x-weatherlyx-geo*` names so server components can pre-render a place page
 *      without prompting for browser geolocation.
 */
export default function middleware(req: NextRequest): NextResponse {
  const nonce = generateNonce();
  const geo = readEdgeGeo(req);

  // ---- Build the modified request-header set ----
  // `headers()` from 'next/headers' inside server components reads the
  // *request* headers that the Edge Runtime forwards to the app origin — NOT
  // the response headers set by middleware.  We therefore clone req.headers,
  // add our nonce + geo keys, and pass them through NextResponse.next() so
  // every RSC can call `(await headers()).get('x-weatherlyx-nonce')` etc.
  const reqHeaders = new Headers(req.headers);
  reqHeaders.set('x-weatherlyx-nonce', nonce);
  if (geo.country)  reqHeaders.set('x-weatherlyx-geo-country', geo.country);
  if (geo.lat)      reqHeaders.set('x-weatherlyx-geo-lat', geo.lat);
  if (geo.lon)      reqHeaders.set('x-weatherlyx-geo-lon', geo.lon);
  if (geo.timezone) reqHeaders.set('x-weatherlyx-tz', geo.timezone);

  // ---- Run the intl middleware first (may produce a locale redirect) ----
  const intlRes = intl(req);

  let res: NextResponse;
  if (intlRes && intlRes.status >= 300 && intlRes.status < 400) {
    // Locale redirect — intl already set the correct Location; propagate it
    // with security headers. Request-header forwarding is a no-op on redirects.
    res = intlRes;
  } else {
    // Pass-through — use NextResponse.next({ request }) so Next.js forwards
    // our modified headers to server components at the origin.
    res = NextResponse.next({ request: { headers: reqHeaders } });
    // Preserve any headers intl set (e.g. the locale-preference cookie).
    if (intlRes) {
      intlRes.headers.forEach((value, key) => res.headers.set(key, value));
    }
  }

  // ---- Also surface nonce on the response (useful for debugging / proxies) ----
  res.headers.set('x-weatherlyx-nonce', nonce);

  // ---- Strict CSP (production) / dev-friendly fallback ----
  const isDev = process.env.NODE_ENV !== 'production';
  const csp = buildCsp({ nonce, dev: isDev });
  res.headers.set('Content-Security-Policy', csp);
  res.headers.set('Strict-Transport-Security', 'max-age=63072000; includeSubDomains; preload');
  res.headers.set('X-Content-Type-Options', 'nosniff');
  res.headers.set('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.headers.set('Permissions-Policy', 'geolocation=(self), camera=(), microphone=(), payment=(), interest-cohort=()');
  // Cross-origin isolation — pairs with COEP if we ever add SharedArrayBuffer.
  res.headers.set('Cross-Origin-Opener-Policy', 'same-origin');
  res.headers.set('Cross-Origin-Resource-Policy', 'same-site');
  // Belt-and-braces alongside CSP frame-ancestors 'none' for older browsers.
  res.headers.set('X-Frame-Options', 'DENY');

  return res;
}

function buildCsp({ nonce, dev }: { nonce: string; dev: boolean }) {
  const apiHost = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000';
  const scriptSrc = dev
    ? `'self' 'nonce-${nonce}' 'strict-dynamic' 'unsafe-eval'`
    : `'self' 'nonce-${nonce}' 'strict-dynamic'`;
  const styleSrc = dev
    ? `'self' 'unsafe-inline'`
    : `'self' 'nonce-${nonce}'`;
  return [
    "default-src 'self'",
    `script-src ${scriptSrc}`,
    `style-src ${styleSrc}`,
    "img-src 'self' data: https: blob:",
    "font-src 'self' data:",
    `connect-src 'self' ${apiHost} https://*.weatherlyx.app https://demotiles.maplibre.org`,
    "worker-src 'self' blob:",
    "frame-ancestors 'none'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    // Trusted Types — block any DOM XSS sink not routed through a named policy.
    // Note: 'default' is intentionally omitted — allowing it would let any
    // call-site that doesn't pick a named policy silently fall through the
    // catch-all, defeating the point of Trusted Types enforcement.
    `require-trusted-types-for 'script'`,
    `trusted-types nextjs#bundler`,
  ].join('; ');
}

function readEdgeGeo(req: NextRequest) {
  const h = req.headers;
  return {
    country:  h.get('cf-ipcountry')   ?? h.get('x-vercel-ip-country') ?? null,
    lat:      h.get('cf-iplatitude')  ?? h.get('x-vercel-ip-latitude') ?? null,
    lon:      h.get('cf-iplongitude') ?? h.get('x-vercel-ip-longitude') ?? null,
    timezone: h.get('cf-timezone')    ?? h.get('x-vercel-ip-timezone') ?? null,
  };
}

function generateNonce(): string {
  const arr = new Uint8Array(16);
  crypto.getRandomValues(arr);
  return btoa(String.fromCharCode(...arr));
}

export const config = {
  matcher: ['/((?!api|_next/static|_next/image|favicon.ico|manifest.webmanifest|sw.js|robots.txt|sitemap.xml|icons|\\.well-known).*)'],
};
