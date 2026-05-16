import type { MetadataRoute } from 'next';

const SITE = process.env.NEXT_PUBLIC_SITE_URL ?? 'https://weatherlyx.app';

/**
 * /robots.txt
 *
 * - Allow the marketing surface and locale pages so search engines can
 *   index them.
 * - Disallow /api/, /offline, /onboarding, and the auth-only /settings,
 *   /trip surfaces. None of those add anything to a search result and a
 *   crawler hitting /api/* burns rate-limit quota for zero value.
 * - Block known crawlers (LLM-training scrapers, archive bots) that
 *   ignore the wildcard rule. They almost always honour their own
 *   User-Agent block.
 */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: '*',
        allow: '/',
        disallow: ['/api/', '/offline', '/onboarding', '/*/settings', '/*/trip'],
      },
      // LLM-scraper opt-outs — they ignore the wildcard but mostly
      // respect a User-Agent-specific Disallow.
      { userAgent: 'GPTBot', disallow: '/' },
      { userAgent: 'OAI-SearchBot', disallow: '/' },
      { userAgent: 'CCBot', disallow: '/' },
      { userAgent: 'ClaudeBot', disallow: '/' },
      { userAgent: 'anthropic-ai', disallow: '/' },
      { userAgent: 'Google-Extended', disallow: '/' },
      { userAgent: 'PerplexityBot', disallow: '/' },
    ],
    sitemap: `${SITE}/sitemap.xml`,
    host: SITE,
  };
}
