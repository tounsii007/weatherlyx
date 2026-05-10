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
 */
const nextConfig = {
  reactStrictMode: true,
  experimental: {
    typedRoutes: true,
  },
  poweredByHeader: false,
  transpilePackages: ['@weatherlyx/ui', '@weatherlyx/api', '@weatherlyx/shared', '@weatherlyx/i18n'],
  images: {
    formats: ['image/avif', 'image/webp'],
    remotePatterns: [
      { protocol: 'https', hostname: 'demotiles.maplibre.org' },
      { protocol: 'https', hostname: 'tile.openstreetmap.org' },
    ],
  },
};

export default withNextIntl(nextConfig);
