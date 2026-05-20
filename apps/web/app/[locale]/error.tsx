'use client';

import { Button, Surface } from '@weatherlyx/ui';
import { AlertCircle, RotateCw } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useEffect } from 'react';

/**
 * LocaleError — route-level error boundary.
 *
 * Next.js calls this whenever a route boundary or its children throw on the
 * server or during hydration.  Surfaces a clear retry affordance and the
 * server-side `digest` for support to look up in Sentry's trace explorer.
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
    // Sentry already auto-captures via @sentry/nextjs; this only adds dev logging.

    console.error('[route-error]', error);
  }, [error]);

  return (
    <main className="mx-auto flex min-h-[60vh] w-full max-w-md items-center px-4 py-12">
      <Surface tier="2" radius="2xl" className="relative w-full overflow-hidden p-6 text-center">
        {/* Soft danger halo to draw attention without panic */}
        <div
          aria-hidden
          className="pointer-events-none absolute -right-12 -top-12 h-32 w-32 rounded-full bg-danger/30 opacity-40 blur-3xl"
        />

        <div className="relative">
          <div className="mx-auto grid h-14 w-14 place-items-center rounded-full bg-danger/15 text-danger">
            <AlertCircle className="h-7 w-7" strokeWidth={1.5} aria-hidden />
          </div>

          <h1 className="mt-4 font-display text-fluid-xl font-semibold tracking-tight-x">
            {t.has('errors.title') ? t('errors.title') : 'Something went sideways'}
          </h1>

          <p className="mt-2 text-fluid-sm text-muted-fg">
            {t.has('errors.body')
              ? t('errors.body')
              : 'A forecast call failed unexpectedly. Tap retry to fetch a fresh one.'}
          </p>

          {error.digest && (
            <p className="mt-3 font-mono text-fluid-xs text-muted-fg/70">
              ref: {error.digest}
            </p>
          )}

          <div className="mt-6">
            <Button
              variant="primary"
              size="md"
              onClick={reset}
              leftIcon={<RotateCw className="h-4 w-4" aria-hidden />}
            >
              {t.has('errors.retry') ? t('errors.retry') : 'Retry'}
            </Button>
          </div>
        </div>
      </Surface>
    </main>
  );
}
