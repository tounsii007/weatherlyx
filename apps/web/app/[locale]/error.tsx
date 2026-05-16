'use client';

import { useEffect } from 'react';
import { useTranslations } from 'next-intl';

/**
 * Route-level error boundary for every `[locale]/*` segment.
 *
 * Next.js calls this whenever a route boundary or its children throw on the
 * server or during hydration. Without it the user lands on a blank page and
 * doesn't know whether to refresh or give up — modern apps surface a clear
 * "we hit a snag, want to retry?" affordance instead.
 *
 * Sentry breadcrumbs already auto-capture the exception via @sentry/nextjs;
 * the `digest` here is the server-side correlation id so support can find
 * it in the trace explorer.
 */
export default function LocaleError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const t = useTranslations();

  useEffect(() => {
    // Log to console for local dev; @sentry/nextjs already auto-captures.
    // eslint-disable-next-line no-console
    console.error('[route-error]', error);
  }, [error]);

  return (
    <main className="min-h-dvh flex items-center justify-center px-6 text-card-fg">
      <div className="max-w-md w-full space-y-4 text-center">
        <h1 className="text-2xl font-semibold">
          {t.has('errors.title') ? t('errors.title') : 'Something went sideways'}
        </h1>
        <p className="text-sm opacity-80">
          {t.has('errors.body')
            ? t('errors.body')
            : 'A forecast call failed unexpectedly. Tap retry to fetch a fresh one.'}
        </p>
        {error.digest ? (
          <p className="text-xs opacity-50 font-mono">ref: {error.digest}</p>
        ) : null}
        <button
          type="button"
          onClick={reset}
          className="inline-flex items-center justify-center rounded-full bg-primary px-5 py-2 text-sm font-medium text-primary-fg hover:opacity-90 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 focus-visible:ring-offset-bg"
        >
          {t.has('errors.retry') ? t('errors.retry') : 'Retry'}
        </button>
      </div>
    </main>
  );
}
