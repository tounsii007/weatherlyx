'use client';

import { AlertTriangle, X } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';

import { useAlertStream, type LiveAlert } from '@/lib/use-alert-stream';

/**
 * Sticky banner that surfaces the most recent severe / extreme alert
 * received over SSE. Dismissable per alert id — once the user closes a
 * specific banner it stays closed for the session even if the same alert
 * comes through again from a Redis retry.
 *
 * We intentionally do NOT show minor / moderate alerts here — those
 * still appear in the dedicated alerts list but don't earn a sticky
 * banner. The threshold is set by `MIN_SEVERITY`.
 */
const MIN_SEVERITY: ReadonlyArray<LiveAlert['severity']> = ['severe', 'extreme'];

export function LiveAlertBanner() {
  const t = useTranslations();
  const { alerts } = useAlertStream();
  const [dismissed, setDismissed] = useState<Set<string>>(new Set());

  const top = alerts.find(
    (a) => MIN_SEVERITY.includes(a.severity) && !dismissed.has(a.id),
  );
  if (!top) return null;

  return (
    <div
      role="alert"
      aria-live="assertive"
      className="fixed inset-x-0 top-0 z-40 bg-danger/95 text-white shadow-lg backdrop-blur"
    >
      <div className="mx-auto flex max-w-5xl items-start gap-3 px-4 py-3">
        <AlertTriangle aria-hidden className="mt-0.5 h-5 w-5 shrink-0" />
        <div className="flex-1 text-sm">
          <div className="font-semibold">{top.headline}</div>
          {top.areas.length > 0 ? (
            <div className="mt-0.5 text-xs opacity-80">{top.areas.slice(0, 3).join(' · ')}</div>
          ) : null}
        </div>
        <button
          type="button"
          aria-label={t.has('alerts.dismiss') ? t('alerts.dismiss') : 'Dismiss alert'}
          onClick={() => setDismissed((prev) => new Set(prev).add(top.id))}
          className="rounded-full p-1 hover:bg-white/10 focus:outline-none focus-visible:ring-2 focus-visible:ring-white"
        >
          <X aria-hidden className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}
