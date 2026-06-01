'use client';

import { Button, Surface } from '@weatherlyx/ui';
import { CheckCircle2, XCircle } from 'lucide-react';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import { useTranslations } from 'next-intl';

import { Paywall } from '@/components/Paywall';

/**
 * UpgradeClient — the body of the /upgrade page.
 *
 * Reads the `?status=` query that Stripe's success/cancel URLs append:
 *   - `success`   → a confirmation card (tier flips once the webhook lands)
 *   - `cancelled` → a gentle "no charge" note above the paywall so the user
 *                   can retry
 *   - otherwise   → just the paywall
 *
 * All colours are token-driven (Surface + success/danger semantic tokens);
 * motion is gated on reduced-motion.
 */
export function UpgradeClient() {
  const t = useTranslations();
  const params = useParams<{ locale: string }>();
  const search = useSearchParams();
  const router = useRouter();
  const locale = params?.locale ?? 'en';
  const status = search?.get('status');

  if (status === 'success') {
    return (
      <Surface tier="2" radius="2xl" className="relative overflow-hidden p-6 sm:p-8">
        <div
          aria-hidden
          className="pointer-events-none absolute -right-16 -top-16 h-48 w-48 rounded-full bg-success/20 blur-3xl"
        />
        <div className="relative flex flex-col items-start gap-3">
          <span className="grid h-12 w-12 place-items-center rounded-2xl bg-success/15 text-success">
            <CheckCircle2 className="h-6 w-6" strokeWidth={1.75} aria-hidden />
          </span>
          <h2 className="font-display text-fluid-xl font-semibold tracking-tight-x">
            {t.has('paywall.successTitle') ? t('paywall.successTitle') : "You're Premium!"}
          </h2>
          <p className="max-w-prose text-fluid-sm text-muted-fg">
            {t.has('paywall.successBody')
              ? t('paywall.successBody')
              : 'Thanks for subscribing. Your premium features are unlocking now.'}
          </p>
          <Button variant="weather" onClick={() => router.push(`/${locale}`)}>
            {t.has('paywall.backHome') ? t('paywall.backHome') : 'Back to weather'}
          </Button>
        </div>
      </Surface>
    );
  }

  return (
    <div className="space-y-4">
      {status === 'cancelled' && (
        <Surface tier="1" radius="xl" className="flex items-center gap-3 p-4">
          <XCircle className="h-5 w-5 shrink-0 text-muted-fg" aria-hidden />
          <p className="text-fluid-sm text-muted-fg">
            {t.has('paywall.cancelledBody')
              ? t('paywall.cancelledBody')
              : 'Checkout cancelled — you weren’t charged. You can upgrade whenever you’re ready.'}
          </p>
        </Surface>
      )}
      <Paywall />
    </div>
  );
}
