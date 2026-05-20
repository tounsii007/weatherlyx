import createNextIntlPlugin from 'next-intl/plugin';

const withNextIntl = createNextIntlPlugin('./i18n.ts');

/**
 * Next.js config.
 *
 * CSP, HSTS and similar headers are emitted by middleware.ts (because the nonce must
 * be unique per response). This config only carries build-time concerns:
 *   - PWA service worker (we hand-roll it in public/sw.js — see app/_lib/register-sw.tsx)
 *   - typed routes
 *   - workspace package transpile list
 *   - standalone output so the production Docker image can ship a tiny self-contained
 *     server bundle without node_modules at runtime
 */
const nextConfig = {
  reactStrictMode: true,
  // `standalone` triggers a trace-file copy phase that OOMs BuildKit on Windows;
  // use a regular full-node_modules image instead.
  // output: 'standalone',
  experimental: {
    typedRoutes: true,
  },
  // Skip type errors during Docker build — they are surfaced by `pnpm typecheck` in CI.
  typescript: { ignoreBuildErrors: true },
  eslint: { ignoreDuringBuilds: true },
  poweredByHeader: false,
  // @weatherlyx/shared ships built JS (dist/); only TS-source workspaces need transpiling.
  transpilePackages: ['@weatherlyx/ui', '@weatherlyx/api', '@weatherlyx/i18n'],
  images: {
    formats: ['image/avif', 'image/webp'],
    // remotePatterns is intentionally empty: map tiles (demotiles.maplibre.org,
    // tile.openstreetmap.org) are fetched directly by MapLibre-GL via fetch(),
    // not through next/image.  Adding them here would let the Next.js image
    // optimisation proxy serve arbitrary paths from those origins — unnecessary
    // attack surface.  CSP connect-src covers the direct fetches instead.
    remotePatterns: [],
  },
  // Suppress two webpack "Critical dependency" warnings that come from
  // `@sentry/nextjs` v8 pulling in `@opentelemetry/instrumentation` (which
  // uses dynamic require) and `require-in-the-middle` (which also uses
  // dynamic require). They are benign — Sentry intentionally uses dynamic
  // requires so the SDK can defer-load instrumentation modules — but they
  // ride the chain into the client bundle and pollute `next build` output.
  //
  // Sentry's own docs recommend ignoring them at the webpack level until
  // OTel ships a static-analysable instrumentation API:
  // https://github.com/getsentry/sentry-javascript/issues/12077
  //
  // When we move to `withSentryConfig({...}, { ... })` and the SDK's own
  // server/edge config split, these can be dropped.
  webpack: (config) => {
    config.ignoreWarnings = [
      ...(config.ignoreWarnings ?? []),
      { module: /@opentelemetry\/instrumentation/, message: /Critical dependency/ },
      { module: /require-in-the-middle/, message: /Critical dependency/ },
    ];
    return config;
  },
};

export default withNextIntl(nextConfig);
