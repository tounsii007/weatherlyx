import createNextIntlPlugin from 'next-intl/plugin';

const withNextIntl = createNextIntlPlugin('./i18n.ts');

/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  experimental: {
    typedRoutes: true,
  },
  transpilePackages: ['@weatherlyx/ui', '@weatherlyx/api', '@weatherlyx/shared', '@weatherlyx/i18n'],
  images: {
    remotePatterns: [
      { protocol: 'https', hostname: 'demotiles.maplibre.org' },
      { protocol: 'https', hostname: 'tile.openstreetmap.org' },
    ],
  },
  async headers() {
    const csp = [
      "default-src 'self'",
      "img-src 'self' data: https: blob:",
      "style-src 'self' 'unsafe-inline'",
      "script-src 'self' 'unsafe-inline'",
      "connect-src 'self' https://api.open-meteo.com https://*.weatherlyx.app https://demotiles.maplibre.org",
      "worker-src 'self' blob:",
      "frame-ancestors 'none'",
    ].join('; ');
    return [
      {
        source: '/:path*',
        headers: [
          { key: 'Content-Security-Policy', value: csp },
          { key: 'Strict-Transport-Security', value: 'max-age=63072000; includeSubDomains; preload' },
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          { key: 'Permissions-Policy', value: 'geolocation=(self), camera=(), microphone=()' },
        ],
      },
    ];
  },
};

export default withNextIntl(nextConfig);
