'use client';

import type { WeatherAlert } from '@weatherlyx/shared';
import { Button, MotionDiv } from '@weatherlyx/ui';
import { AnimatePresence } from 'framer-motion';
import { AlertTriangle, X } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';

/**
 * ActiveAlertsBanner — inline alerts above the hero that come bundled with
 * the weather payload (no separate fetch).
 *
 * Differs from LiveAlertBanner in two ways:
 *   1. Source: it reads `wx.data.alerts` from the weather response instead of
 *      subscribing to the SSE stream.  This means the banner is always
 *      consistent with the displayed forecast and renders on the first paint.
 *   2. Placement: inline, not fixed.  Pushed above the hero so the user sees
 *      the warning in context with the place they just opened.
 */
const MIN_SEVERITY: ReadonlyArray<WeatherAlert['severity']> = ['severe', 'extreme', 'moderate'];

interface ActiveAlertsBannerProps {
  alerts: WeatherAlert[] | undefined;
}

export function ActiveAlertsBanner({ alerts }: ActiveAlertsBannerProps) {
  const t = useTranslations();
  const [dismissed, setDismissed] = useState<Set<string>>(new Set());

  const top = (alerts ?? []).find(
    (a) => MIN_SEVERITY.includes(a.severity) && !dismissed.has(a.id),
  );

  return (
    <AnimatePresence>
      {top && (
        <MotionDiv
          key={top.id}
          role="alert"
          aria-live="polite"
          initial={{ y: -8, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          exit={{ y: -8, opacity: 0 }}
          transition={{ type: 'spring', stiffness: 400, damping: 30 }}
          className={[
            'relative overflow-hidden rounded-2xl border backdrop-blur-glass',
            severityChrome(top.severity),
          ].join(' ')}
        >
          <div className="flex items-start gap-3 p-4">
            <span className="relative grid h-9 w-9 shrink-0 place-items-center rounded-full bg-white/15">
              <AlertTriangle aria-hidden className="h-5 w-5" />
              {(top.severity === 'severe' || top.severity === 'extreme') && (
                <span className="pointer-events-none absolute inset-0 rounded-full bg-white/25 animate-pulse-ring" />
              )}
            </span>
            <div className="min-w-0 flex-1 pt-1">
              <div className="font-display text-fluid-base font-semibold leading-tight tracking-tight-x">
                {top.headline}
              </div>
              {top.areas.length > 0 && (
                <div className="mt-0.5 truncate text-fluid-xs opacity-80">
                  {top.areas.slice(0, 3).join(' · ')}
                </div>
              )}
              {top.body && (
                <div className="mt-1 line-clamp-2 text-fluid-xs opacity-90">{top.body}</div>
              )}
              {(alerts ?? []).length > 1 && (
                <div className="mt-1 text-[11px] opacity-70">
                  +{((alerts ?? []).length - 1)} more
                </div>
              )}
            </div>
            <Button
              variant="ghost"
              size="icon"
              onClick={() => setDismissed((prev) => new Set(prev).add(top.id))}
              aria-label={t.has('alerts.dismiss') ? t('alerts.dismiss' as never) : 'Dismiss alert'}
              className="h-9 w-9 text-current hover:bg-white/15"
            >
              <X aria-hidden className="h-4 w-4" />
            </Button>
          </div>
        </MotionDiv>
      )}
    </AnimatePresence>
  );
}

/**
 * Map severity to background + border + text classes. Extreme is a louder
 * danger red; moderate is warning amber. Keeps the visual hierarchy aligned
 * with how the AlertSeverity enum reads.
 */
function severityChrome(s: WeatherAlert['severity']): string {
  switch (s) {
    case 'extreme':
      return 'border-danger/40 bg-danger/85 text-white shadow-[0_8px_32px_-8px_hsl(var(--danger)/0.6)]';
    case 'severe':
      return 'border-danger/30 bg-danger/15 text-danger';
    case 'moderate':
      return 'border-warning/30 bg-warning/15 text-warning';
    case 'minor':
      return 'border-info/30 bg-info/15 text-info';
    default:
      return 'border-white/10 bg-surface-2/60 text-fg';
  }
}
