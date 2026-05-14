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
    remotePatterns: [
      { protocol: 'https', hostname: 'demotiles.maplibre.org' },
      { protocol: 'https', hostname: 'tile.openstreetmap.org' },
    ],
  },
};

export default withNextIntl(nextConfig);
