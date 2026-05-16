'use client';

import { Bell, BellOff } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useEffect, useState } from 'react';

import { disablePush, enablePush, readPushState, type PushState } from '@/lib/push';

export interface PushOptInProps {
  placeId: number;
  apiBaseUrl: string;
  /** Optional bearer token if the visitor is logged in. */
  authToken?: string;
}

/**
 * Soft-prompt CTA that asks the user once whether they want severe weather
 * alerts pushed to their device. We never auto-trigger the system
 * `Notification.requestPermission()` dialog on page load — that's the #1
 * dark-pattern on the modern web and triggers an instant "denied" the
 * majority of the time. Instead we render an explanation card; the system
 * prompt only fires after an explicit click.
 *
 * After `denied`, browsers permanently remember the choice. We surface that
 * state with instructions on how to re-enable from the site settings so the
 * user has a path back without dead-ending.
 */
export function PushOptIn({ placeId, apiBaseUrl, authToken }: PushOptInProps) {
  const t = useTranslations();
  const [state, setState] = useState<PushState | 'loading'>('loading');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    readPushState().then(setState);
  }, []);

  if (state === 'loading' || state === 'unsupported') return null;

  async function onEnable() {
    setBusy(true);
    setError(null);
    // exactOptionalPropertyTypes: only forward authToken when defined.
    const out = await enablePush(
      authToken !== undefined
        ? { apiBaseUrl, placeId, authToken }
        : { apiBaseUrl, placeId },
    );
    if (!out.ok) setError(out.reason ?? 'unknown');
    setState(await readPushState());
    setBusy(false);
  }

  async function onDisable() {
    setBusy(true);
    await disablePush();
    setState(await readPushState());
    setBusy(false);
  }

  if (state === 'subscribed') {
    return (
      <div className="flex items-center gap-3 rounded-2xl border border-white/10 bg-card/40 p-3 text-sm">
        <Bell aria-hidden className="h-4 w-4 text-success" />
        <span className="flex-1">
          {t.has('push.subscribedLine') ? t('push.subscribedLine') : "You'll get severe weather alerts here."}
        </span>
        <button
          type="button"
          onClick={onDisable}
          disabled={busy}
          className="rounded-full px-3 py-1 text-xs opacity-70 hover:opacity-100 disabled:opacity-40"
        >
          {t.has('push.disable') ? t('push.disable') : 'Disable'}
        </button>
      </div>
    );
  }

  if (state === 'denied') {
    return (
      <div className="rounded-2xl border border-warning/40 bg-card/40 p-3 text-sm">
        <div className="flex items-start gap-3">
          <BellOff aria-hidden className="mt-0.5 h-4 w-4 text-warning" />
          <div className="space-y-1">
            <div className="font-medium">
              {t.has('push.deniedTitle') ? t('push.deniedTitle') : 'Notifications are blocked'}
            </div>
            <p className="opacity-80">
              {t.has('push.deniedBody')
                ? t('push.deniedBody')
                : 'To get severe-weather alerts, allow notifications in your browser settings.'}
            </p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="rounded-2xl border border-white/10 bg-card/40 p-4">
      <div className="flex items-start gap-3">
        <Bell aria-hidden className="mt-0.5 h-5 w-5 text-primary" />
        <div className="flex-1 space-y-1">
          <h3 className="font-medium">
            {t.has('push.title') ? t('push.title') : 'Get severe-weather alerts'}
          </h3>
          <p className="text-sm opacity-80">
            {t.has('push.body')
              ? t('push.body')
              : 'Receive thunder, snow and wind alerts for this place even when the tab is closed.'}
          </p>
          {error ? (
            <p className="text-xs text-danger">
              {t.has('push.errorPrefix') ? t('push.errorPrefix') : 'Could not subscribe'}: {error}
            </p>
          ) : null}
        </div>
      </div>
      <div className="mt-3 flex justify-end gap-2">
        <button
          type="button"
          onClick={onEnable}
          disabled={busy}
          className="rounded-full bg-primary px-4 py-2 text-sm font-medium text-primary-fg hover:opacity-90 disabled:opacity-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 focus-visible:ring-offset-bg"
        >
          {busy
            ? t.has('push.enabling') ? t('push.enabling') : 'Enabling…'
            : t.has('push.enable') ? t('push.enable') : 'Enable alerts'}
        </button>
      </div>
    </div>
  );
}
