import { setRequestLocale } from 'next-intl/server';
import { getTranslations } from 'next-intl/server';
import { Suspense } from 'react';

import { UpgradeClient } from './_upgrade-client';

export const dynamic = 'force-dynamic';

/**
 * Upgrade / paywall page.
 *
 * Server shell handles the locale + page title (free SSR/SEO); the interactive
 * paywall, checkout call, and Stripe return-status handling live in the client
 * subtree. The client reads `useSearchParams`, so it is wrapped in Suspense per
 * Next's requirement.
 */
export default async function UpgradePage({
  params,
}: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations();
  return (
    <main className="mx-auto max-w-3xl px-4 pt-12 pb-24 text-card-fg">
      <header className="mb-6 space-y-1">
        <h1 className="font-display text-fluid-2xl font-semibold tracking-tight-xx">
          {t.has('premium.title') ? t('premium.title') : 'Go Premium'}
        </h1>
        <p className="text-fluid-sm text-muted-fg">
          {t.has('paywall.subtitle')
            ? t('paywall.subtitle')
            : 'Plan around the weather with pro-grade tools.'}
        </p>
      </header>
      <Suspense fallback={null}>
        <UpgradeClient />
      </Suspense>
    </main>
  );
}
