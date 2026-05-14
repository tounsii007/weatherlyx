import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { unstable_setRequestLocale as setRequestLocale } from 'next-intl/server';

import { CityDashboard } from '@/components/CityDashboard';

/**
 * SSG/ISR city page. Top cities (>100k pop) get baked at build time;
 * the long tail uses on-demand SSR with a 30-min revalidation window.
 */
export const dynamicParams = true;
export const revalidate = 1800;

const TOP_CITIES_FOR_BUILD = 200; // ramp up to 20k via the worker once geo seed is loaded

export async function generateStaticParams() {
  // Best-effort — if the API is unreachable at build, we just ship 0 SSG pages.
  // The route still works dynamically for anything users browse to.
  // Skip the API call entirely when the build environment can't reach the API
  // (e.g. inside BuildKit, where there is no service discovery).
  if (process.env.SKIP_SSG === '1' || !process.env.NEXT_PUBLIC_API_URL) return [];
  try {
    const apiBase = process.env.NEXT_PUBLIC_API_URL;
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 3000);
    const r = await fetch(`${apiBase}/v1/places/top?limit=${TOP_CITIES_FOR_BUILD}`, {
      next: { revalidate: 86_400 },
      signal: controller.signal,
    });
    clearTimeout(timeout);
    if (!r.ok) return [];
    const places = (await r.json()) as Array<{ id: number; asciiName: string; countryCode: string }>;
    const locales = ['en','de','fr','ar','es','it','tr','hi','zh','pt'] as const;
    return locales.flatMap((locale) =>
      places.map((p) => ({
        locale,
        city: `${slugify(p.asciiName)}-${p.countryCode.toLowerCase()}-${p.id}`,
      })),
    );
  } catch {
    return [];
  }
}

function slugify(s: string) {
  return s.toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
}

function parseCitySlug(slug: string): { id: number } | null {
  const m = /-(\d+)$/.exec(slug);
  if (!m) return null;
  return { id: Number(m[1]) };
}

interface PageProps {
  params: Promise<{ locale: string; city: string }>;
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { locale, city } = await params;
  const parsed = parseCitySlug(city);
  if (!parsed) return {};
  // Skip the API hit at build time when the env opts out — otherwise an
  // unreachable backend turns `next build` into an unbounded hang because the
  // generated API client uses fetch with no default timeout.
  if (process.env.SKIP_SSG === '1' || !process.env.NEXT_PUBLIC_API_URL) return {};
  const apiBase = process.env.NEXT_PUBLIC_API_URL;

  let placeName = '';
  let country = '';
  try {
    const wxResp = await fetch(
      `${apiBase}/v1/weather?placeId=${parsed.id}&lang=${locale}`,
      { signal: AbortSignal.timeout(4000), next: { revalidate: 600 } },
    );
    if (!wxResp.ok) return {};
    const wx = (await wxResp.json()) as { place: { name: string; country: string } };
    placeName = wx.place.name;
    country = wx.place.country;
  } catch {
    return {};
  }

  const title = `${placeName} weather — ${country}`;
  const url = `/${locale}/${city}`;
  const ogUrl = `/api/og?id=${parsed.id}&locale=${locale}`;

  // hreflang alternates pointing at the same place in every locale
  const locales = ['en','de','fr','ar','es','it','tr','hi','zh','pt'];
  const languages: Record<string, string> = {};
  for (const l of locales) languages[l] = `/${l}/${city}`;
  languages['x-default'] = `/en/${city}`;

  return {
    title,
    description: `Hourly, 7-day and severe-weather forecast for ${placeName}, ${country}.`,
    alternates: { canonical: url, languages },
    openGraph: {
      type: 'website',
      url,
      title,
      siteName: 'WeatherlyX',
      images: [{ url: ogUrl, width: 1200, height: 630 }],
    },
    twitter: { card: 'summary_large_image', images: [ogUrl] },
  };
}

export default async function CityPage({ params }: PageProps) {
  const { locale, city } = await params;
  setRequestLocale(locale);
  const parsed = parseCitySlug(city);
  if (!parsed) notFound();
  return (
    <main className="relative mx-auto max-w-3xl px-4 pt-8 pb-24">
      <CityDashboard placeId={parsed.id} />
    </main>
  );
}
