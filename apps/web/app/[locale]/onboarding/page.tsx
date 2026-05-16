import { unstable_setRequestLocale as setRequestLocale } from 'next-intl/server';
import { getTranslations } from 'next-intl/server';

import { OnboardingClient } from './_onboarding-client';

export const dynamic = 'force-dynamic';

/**
 * 3-step onboarding flow.
 *   1. Allow geolocation (or skip).
 *   2. Pick units (metric / imperial preset).
 *   3. Opt into severe-weather notifications (or skip).
 *
 * Each step writes through to the existing Zustand store so the user lands
 * on the home page with a fully-configured profile. Skip is always
 * available — modern apps do not gate the core experience on permission
 * acceptance.
 */
export default async function OnboardingPage({
  params,
}: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations();
  const apiBaseUrl = process.env.NEXT_PUBLIC_API_URL ?? '';
  return (
    <main className="min-h-dvh flex items-center justify-center px-6 py-12 text-card-fg">
      <div className="w-full max-w-md">
        <h1 className="sr-only">
          {t.has('onboarding.title') ? t('onboarding.title') : 'Welcome'}
        </h1>
        <OnboardingClient apiBaseUrl={apiBaseUrl} locale={locale} />
      </div>
    </main>
  );
}
