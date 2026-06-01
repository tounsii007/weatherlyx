'use client';

import { BillingUnconfiguredError } from '@weatherlyx/api';
import { Button, Surface, useToast } from '@weatherlyx/ui';
import { Sparkles, History, Radar, Route, BadgeCheck, Check } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';

import { useApi } from '@/lib/api-context';

import { PremiumBadge } from './PremiumBadge';

/** Benefit rows — icon + i18n key + English fallback. */
const BENEFITS: ReadonlyArray<{
  icon: React.ComponentType<{ className?: string; 'aria-hidden'?: boolean; strokeWidth?: number }>;
  key: string;
  fallback: string;
}> = [
  { icon: History, key: 'premium.features.history',       fallback: '40-year historical data' },
  { icon: Radar,   key: 'premium.features.advancedRadar', fallback: 'Advanced radar layers' },
  { icon: Route,   key: 'premium.features.aiPlanner',     fallback: 'AI-powered trip planner' },
  { icon: BadgeCheck, key: 'premium.features.adsFree',    fallback: 'Ad-free everywhere' },
];

export interface PaywallProps {
  /** Optional heading override; defaults to the `paywall.title` message. */
  title?: string;
  /** Optional sub-heading override; defaults to the `paywall.subtitle` message. */
  description?: string;
  /** Compact variant for inline use (e.g. inside the trip planner gate). */
  compact?: boolean;
}

/**
 * Paywall — the upgrade surface. Lists the premium benefits and an "Upgrade"
 * button that creates a Stripe Checkout Session and redirects the browser to
 * the hosted URL.
 *
 * Error handling:
 *   - {@link BillingUnconfiguredError} (server 503) → a friendly "billing
 *     unavailable" toast instead of a generic failure.
 *   - 401 (signed-out) → prompts the user to sign in. The typed client throws a
 *     ky HTTPError; we surface a sign-in hint for any non-config error.
 *
 * Motion respects reduced-motion. Colours are token-driven (Surface + Button
 * `weather`/`primary` variants) — no hardcoded colours, light + dark safe.
 */
export function Paywall({ title, description, compact = false }: PaywallProps) {
  const t = useTranslations();
  const api = useApi();
  const toast = useToast();
  const [busy, setBusy] = useState(false);

  const heading = title ?? (t.has('paywall.title') ? t('paywall.title') : 'Unlock WeatherlyX Premium');
  const sub =
    description ??
    (t.has('paywall.subtitle')
      ? t('paywall.subtitle')
      : 'Plan around the weather with pro-grade tools.');
  const ctaLabel = t.has('paywall.upgrade') ? t('paywall.upgrade') : 'Upgrade';

  async function onUpgrade() {
    setBusy(true);
    try {
      const { url } = await api.createCheckoutSession();
      // Hand off to Stripe's hosted Checkout.
      window.location.assign(url);
    } catch (err) {
      if (err instanceof BillingUnconfiguredError) {
        toast.push({
          tone: 'warning',
          title: t.has('paywall.unconfiguredTitle') ? t('paywall.unconfiguredTitle') : 'Billing unavailable',
          description: t.has('paywall.unconfiguredBody')
            ? t('paywall.unconfiguredBody')
            : 'Subscriptions aren’t set up yet. Please check back soon.',
        });
      } else {
        // Most commonly a 401 — the user needs to sign in first.
        toast.push({
          tone: 'danger',
          title: t.has('paywall.errorTitle') ? t('paywall.errorTitle') : 'Could not start checkout',
          description: t.has('paywall.errorBody')
            ? t('paywall.errorBody')
            : 'Please sign in and try again.',
        });
      }
      setBusy(false);
    }
    // On success we navigate away, so we intentionally leave `busy` true.
  }

  return (
    <Surface
      tier="2"
      radius="2xl"
      className="relative overflow-hidden p-6 sm:p-8"
    >
      {/* Soft accent halo — token-tinted, decorative. */}
      <div
        aria-hidden
        className="pointer-events-none absolute -right-16 -top-16 h-48 w-48 rounded-full bg-weather/20 blur-3xl"
      />
      <div className="relative">
        <div className="mb-4 flex items-center gap-3">
          <span className="grid h-11 w-11 place-items-center rounded-2xl bg-weather/15 text-weather">
            <Sparkles className="h-5 w-5" strokeWidth={1.75} aria-hidden />
          </span>
          <PremiumBadge />
        </div>

        <h2 className="font-display text-fluid-xl font-semibold tracking-tight-x">{heading}</h2>
        <p className="mt-1.5 max-w-prose text-fluid-sm text-muted-fg">{sub}</p>

        <ul className={`mt-6 grid gap-3 ${compact ? '' : 'sm:grid-cols-2'}`}>
          {BENEFITS.map((b) => {
            const Icon = b.icon;
            const text = t.has(b.key) ? t(b.key) : b.fallback;
            return (
              <li key={b.key} className="flex items-center gap-3">
                <span className="grid h-8 w-8 shrink-0 place-items-center rounded-xl bg-surface-1/70 text-weather">
                  <Icon className="h-4 w-4" strokeWidth={1.75} aria-hidden />
                </span>
                <span className="flex items-center gap-1.5 text-fluid-sm">
                  <Check className="h-3.5 w-3.5 text-success" aria-hidden />
                  {text}
                </span>
              </li>
            );
          })}
        </ul>

        <div className="mt-7 flex flex-wrap items-center gap-3">
          <Button variant="weather" onClick={onUpgrade} loading={busy} disabled={busy}>
            {ctaLabel}
          </Button>
          <span className="text-fluid-xs text-muted-fg">
            {t.has('paywall.note') ? t('paywall.note') : 'Cancel anytime.'}
          </span>
        </div>
      </div>
    </Surface>
  );
}
