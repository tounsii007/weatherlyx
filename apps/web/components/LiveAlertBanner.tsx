'use client';

import { Button, MotionDiv } from '@weatherlyx/ui';
import { AnimatePresence } from 'framer-motion';
import { AlertTriangle, X } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';

import { useAlertStream, type LiveAlert } from '@/lib/use-alert-stream';

/**
 * LiveAlertBanner — sticky severe-weather notification.
 *
 * Renders the most recent severe / extreme alert received over SSE in a
 * danger-tinted, glassy bar at the top of the viewport.  Each alert can be
 * dismissed and stays dismissed for the session (idempotent against Redis
 * retries delivering the same payload).
 *
 * Layout
 * ------
 *   - Slide down + scale on mount
 *   - Pulsing warning icon on the left
 *   - Headline + first 3 affected areas (truncated)
 *   - Right-aligned close button (Button variant=ghost)
 *
 * a11y: `role="alert"` + `aria-live="assertive"` for instant SR announcement.
 */
const MIN_SEVERITY: ReadonlyArray<LiveAlert['severity']> = ['severe', 'extreme'];

export function LiveAlertBanner() {
  const t = useTranslations();
  const { alerts } = useAlertStream();
  const [dismissed, setDismissed] = useState<Set<string>>(new Set());

  const top = alerts.find(
    (a) => MIN_SEVERITY.includes(a.severity) && !dismissed.has(a.id),
  );

  return (
    <AnimatePresence>
      {top && (
        <MotionDiv
          key={top.id}
          role="alert"
          aria-live="assertive"
          initial={{ y: -32, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          exit={{ y: -32, opacity: 0 }}
          transition={{ type: 'spring', stiffness: 380, damping: 32 }}
          className="fixed inset-x-0 top-0 z-40 border-b border-danger/40 bg-danger/85 text-white shadow-[0_8px_32px_-8px_hsl(var(--danger)/0.6)] backdrop-blur-glass-heavy"
        >
          <div className="mx-auto flex max-w-5xl items-start gap-3 px-4 py-3 pt-safe-top">
            <span className="relative grid h-9 w-9 shrink-0 place-items-center rounded-full bg-white/15">
              <AlertTriangle aria-hidden className="h-5 w-5" />
              <span className="pointer-events-none absolute inset-0 rounded-full bg-white/25 animate-pulse-ring" />
            </span>
            <div className="flex-1 min-w-0 pt-1">
              <div className="font-display text-fluid-base font-semibold leading-tight tracking-tight-x">
                {top.headline}
              </div>
              {top.areas.length > 0 && (
                <div className="mt-0.5 truncate text-fluid-xs text-white/80">
                  {top.areas.slice(0, 3).join(' · ')}
                </div>
              )}
            </div>
            <Button
              variant="ghost"
              size="icon"
              onClick={() => setDismissed((prev) => new Set(prev).add(top.id))}
              aria-label={t.has('alerts.dismiss') ? t('alerts.dismiss') : 'Dismiss alert'}
              className="h-9 w-9 text-white hover:bg-white/15"
            >
              <X aria-hidden className="h-4 w-4" />
            </Button>
          </div>
        </MotionDiv>
      )}
    </AnimatePresence>
  );
}
