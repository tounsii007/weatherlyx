import type { MetadataRoute } from 'next';

/**
 * Sitemap with hreflang alternates. Lists locale roots + the top-N city pages
 * that we expect Google to want first; the long tail of city pages is
 * discovered via internal linking.
 */
const SITE = process.env.NEXT_PUBLIC_SITE_URL ?? 'https://weatherlyx.app';
const LOCALES = ['en','de','fr','ar','es','it','tr','hi','zh','pt'] as const;

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const out: MetadataRoute.Sitemap = LOCALES.map((l) => ({
    url: `${SITE}/${l}`,
    lastModified: new Date(),
    changeFrequency: 'hourly',
    priority: 0.9,
    alternates: { languages: Object.fromEntries(LOCALES.map((x) => [x, `${SITE}/${x}`])) },
  }));

  if (process.env.SKIP_SSG === '1' || !process.env.NEXT_PUBLIC_API_URL) return out;
  try {
    const apiBase = process.env.NEXT_PUBLIC_API_URL;
    const r = await fetch(`${apiBase}/v1/places/top?limit=2000`, {
      next: { revalidate: 86400 },
      signal: AbortSignal.timeout(5000),
    });
    if (r.ok) {
      const places = (await r.json()) as Array<{ id: number; asciiName: string; countryCode: string }>;
      for (const p of places) {
        const slug = `${p.asciiName.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${p.countryCode.toLowerCase()}-${p.id}`;
        const langs = Object.fromEntries(LOCALES.map((l) => [l, `${SITE}/${l}/${slug}`]));
        for (const l of LOCALES) {
          out.push({
            url: `${SITE}/${l}/${slug}`,
            changeFrequency: 'hourly',
            priority: 0.7,
            alternates: { languages: langs },
          });
        }
      }
    }
  } catch {/* ignore */}
  return out;
}
