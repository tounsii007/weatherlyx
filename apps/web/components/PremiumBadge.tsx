'use client';

import { Pill } from '@weatherlyx/ui';
import { Sparkles } from 'lucide-react';
import { useTranslations } from 'next-intl';

/**
 * PremiumBadge — a compact "Premium" pill for premium surfaces (trip planner,
 * historical/climate).
 *
 * Pure presentation: it does not check the user's tier, so it works as a
 * "this is a premium feature" marker regardless of whether gating is enforced.
 * Colours come from the {@link Pill} primitive's `weather` tone, which picks up
 * the runtime accent token — no hardcoded colours, light + dark safe.
 */
export function PremiumBadge({ className }: { className?: string }) {
  const t = useTranslations();
  const label = t.has('premium.badge') ? t('premium.badge') : 'Premium';
  return (
    <Pill tone="weather" size="sm" className={className}>
      <Sparkles className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden />
      {label}
    </Pill>
  );
}
