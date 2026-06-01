import { setRequestLocale } from 'next-intl/server';
import { getTranslations } from 'next-intl/server';

import { PremiumBadge } from '@/components/PremiumBadge';

import { TripPlannerClient } from './_trip-client';

export const dynamic = 'force-dynamic';

/**
 * Trip Planner — premium feature.
 *
 * Server component wrapper just for the locale + page title; the form,
 * map, and POST to /v1/premium/trip live in the client subtree.
 */
export default async function TripPage({
  params,
}: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations();
  const apiBaseUrl = process.env.NEXT_PUBLIC_API_URL ?? '';
  return (
    <main className="mx-auto max-w-3xl px-4 pt-12 pb-24 text-card-fg">
      <header className="mb-6 space-y-1">
        <div className="flex items-center gap-3">
          <h1 className="text-2xl font-semibold">
            {t.has('trip.title') ? t('trip.title') : 'Trip planner'}
          </h1>
          <PremiumBadge />
        </div>
        <p className="text-sm opacity-70">
          {t.has('trip.subtitle')
            ? t('trip.subtitle')
            : 'Score severe-weather risk along each leg of a multi-stop journey.'}
        </p>
      </header>
      <TripPlannerClient apiBaseUrl={apiBaseUrl} />
    </main>
  );
}
