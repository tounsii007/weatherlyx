'use client';

import { useEffect } from 'react';
import { useTranslations } from 'next-intl';

/**
 * Per-city-page error boundary. A specific place id might 404 in the
 * upstream API, but the rest of the app is fine — show a "this place isn't
 * available right now" card with a back link instead of blanking the whole
 * route.
 */
export default function CityError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const t = useTranslations();
  useEffect(() => {
    // eslint-disable-next-line no-console
    console.error('[city-page-error]', error);
  }, [error]);

  return (
    <main className="mx-auto max-w-2xl px-4 pt-12 pb-24 text-card-fg">
      <div className="rounded-3xl border border-white/10 bg-card/60 p-8 text-center space-y-4">
        <h1 className="text-xl font-semibold">
          {t.has('errors.cityTitle') ? t('errors.cityTitle') : 'Forecast unavailable'}
        </h1>
        <p className="text-sm opacity-80">
          {t.has('errors.cityBody')
            ? t('errors.cityBody')
            : 'We could not load this place right now. The provider chain may be temporarily degraded.'}
        </p>
        {error.digest ? (
          <p className="text-xs opacity-50 font-mono">ref: {error.digest}</p>
        ) : null}
        <div className="flex items-center justify-center gap-3">
          <button
            type="button"
            onClick={reset}
            className="rounded-full bg-primary px-5 py-2 text-sm font-medium text-primary-fg hover:opacity-90 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 focus-visible:ring-offset-bg"
          >
            {t.has('errors.retry') ? t('errors.retry') : 'Retry'}
          </button>
          <a
            href="../"
            className="rounded-full border border-white/10 px-5 py-2 text-sm opacity-80 hover:opacity-100"
          >
            {t.has('nav.home') ? t('nav.home') : 'Back home'}
          </a>
        </div>
      </div>
    </main>
  );
}
