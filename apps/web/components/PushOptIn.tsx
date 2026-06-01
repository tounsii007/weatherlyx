'use client';

import { Button, Surface, useToast } from '@weatherlyx/ui';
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
 * PushOptIn — soft-prompt CTA for severe-weather push notifications.
 *
 * Critical UX rule: never auto-trigger `Notification.requestPermission()`
 * on page load.  Browser permission UIs treat that as the #1 dark-pattern
 * and surface an instant "denied" the majority of the time.  This card
 * explains the value first; the actual prompt only fires after an
 * explicit click on the Enable button.
 *
 * State machine
 * -------------
 *   loading      → nothing rendered (avoids layout pop)
 *   unsupported  → nothing rendered (browser can't handle web push)
 *   prompt       → CTA card with Enable button
 *   subscribed   → confirmation row with Disable
 *   denied       → instructions row (can't programmatically re-prompt)
 */
export function PushOptIn({ placeId, apiBaseUrl, authToken }: PushOptInProps) {
  const t = useTranslations();
  /** Translate with an English fallback, mirroring the `t.has()` pattern used
   *  throughout this component so a not-yet-translated key never renders blank. */
  const tt = (key: string, fallback: string): string =>
    t.has(key as never) ? t(key as never) : fallback;
  const toast = useToast();
  const [state, setState] = useState<PushState | 'loading'>('loading');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Which alert severities to receive. Maps to the subscription `types` array
  // the backend fan-out filters on (`severity = ANY(types)`).
  const [severities, setSeverities] = useState<string[]>(['severe', 'extreme']);

  useEffect(() => {
    // readPushState can throw on hostile environments (insecure context,
    // permissions API denied at the OS level).  Fall back to 'unsupported'
    // so the card renders nothing instead of leaving the state at 'loading'
    // forever or causing an unhandled promise rejection.
    readPushState()
      .then((s) => setState(s))
      .catch(() => setState('unsupported'));
  }, []);

  if (state === 'loading' || state === 'unsupported') return null;

  async function onEnable() {
    setBusy(true);
    setError(null);
    const out = await enablePush(
      authToken !== undefined
        ? { apiBaseUrl, placeId, authToken, types: severities }
        : { apiBaseUrl, placeId, types: severities },
    );
    if (!out.ok) {
      setError(out.reason ?? 'unknown');
      toast.push({
        tone: 'danger',
        title: tt('push.toast.subscribeFailTitle', 'Could not subscribe'),
        description: out.reason ?? tt('push.toast.subscribeFailBody', 'Try again in a moment.'),
      });
    } else {
      toast.push({
        tone: 'success',
        title: tt('push.toast.enabledTitle', 'Alerts enabled'),
        description: tt('push.toast.enabledBody', 'Severe-weather notifications will reach this device.'),
      });
    }
    setState(await readPushState());
    setBusy(false);
  }

  async function onDisable() {
    setBusy(true);
    await disablePush();
    setState(await readPushState());
    toast.push({
      tone: 'info',
      title: tt('push.toast.disabledTitle', 'Alerts disabled'),
      description: tt('push.toast.disabledBody', 'You won’t receive severe-weather notifications.'),
    });
    setBusy(false);
  }

  if (state === 'subscribed') {
    return (
      <Surface tier="2" radius="2xl" className="flex items-center gap-3 p-4">
        <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-success/15 text-success">
          <Bell aria-hidden className="h-4 w-4" />
        </span>
        <span className="flex-1 text-fluid-sm">
          {t.has('push.subscribedLine')
            ? t('push.subscribedLine')
            : "You'll get severe weather alerts here."}
        </span>
        <Button variant="ghost" size="sm" onClick={onDisable} loading={busy}>
          {t.has('push.disable') ? t('push.disable') : 'Disable'}
        </Button>
      </Surface>
    );
  }

  if (state === 'denied') {
    return (
      <Surface
        tier="2"
        radius="2xl"
        className="border-warning/30 bg-warning/[0.05] p-4"
      >
        <div className="flex items-start gap-3">
          <span className="mt-0.5 grid h-9 w-9 shrink-0 place-items-center rounded-full bg-warning/15 text-warning">
            <BellOff aria-hidden className="h-4 w-4" />
          </span>
          <div className="space-y-1">
            <div className="font-display text-fluid-base font-semibold tracking-tight-x">
              {t.has('push.deniedTitle')
                ? t('push.deniedTitle')
                : 'Notifications are blocked'}
            </div>
            <p className="text-fluid-sm text-muted-fg">
              {t.has('push.deniedBody')
                ? t('push.deniedBody')
                : 'To get severe-weather alerts, allow notifications in your browser settings.'}
            </p>
          </div>
        </div>
      </Surface>
    );
  }

  return (
    <Surface tier="2" radius="2xl" className="relative overflow-hidden p-5">
      {/* Soft weather-glow halo to draw the eye */}
      <div
        aria-hidden
        className="pointer-events-none absolute -right-12 -top-12 h-32 w-32 rounded-full bg-weather-glow opacity-25 blur-3xl"
      />
      <div className="relative flex items-start gap-3">
        <span className="relative mt-0.5 grid h-10 w-10 shrink-0 place-items-center rounded-full bg-weather/15 text-weather">
          <Bell aria-hidden className="h-5 w-5" />
          <span className="pointer-events-none absolute inset-0 rounded-full bg-weather/25 animate-pulse-ring" />
        </span>
        <div className="flex-1 space-y-1">
          <h3 className="font-display text-fluid-base font-semibold tracking-tight-x">
            {t.has('push.title') ? t('push.title') : 'Get severe-weather alerts'}
          </h3>
          <p className="text-fluid-sm text-muted-fg">
            {t.has('push.body')
              ? t('push.body')
              : 'Receive thunder, snow and wind alerts for this place even when the tab is closed.'}
          </p>
          {error && (
            <p className="text-fluid-xs text-danger">
              {t.has('push.errorPrefix') ? t('push.errorPrefix') : 'Could not subscribe'}: {error}
            </p>
          )}
        </div>
      </div>

      {/* Severity threshold — which alerts actually reach this device. */}
      <div className="relative mt-4">
        <div className="mb-2 text-[11px] font-semibold uppercase tracking-[0.16em] text-muted-fg">
          {t.has('push.severityLabel') ? t('push.severityLabel') : 'Notify me about'}
        </div>
        <SeverityPicker value={severities} onChange={setSeverities} t={t} />
      </div>

      <div className="mt-4 flex justify-end gap-2">
        <Button
          variant="weather"
          size="md"
          onClick={onEnable}
          loading={busy}
          disabled={severities.length === 0}
        >
          {busy
            ? t.has('push.enabling') ? t('push.enabling') : 'Enabling…'
            : t.has('push.enable') ? t('push.enable') : 'Enable alerts'}
        </Button>
      </div>
    </Surface>
  );
}

/** All four CAP severities, loudest first. Each maps to a value in the
 *  subscription `types` array the backend fan-out filters on. The display label
 *  is resolved from `push.severity.<value>` at render time; English copy here is
 *  the no-i18n fallback. */
const SEVERITY_OPTIONS: ReadonlyArray<{ value: string; fallback: string; tone: string }> = [
  { value: 'extreme', fallback: 'Extreme', tone: 'border-danger/40 bg-danger/15 text-danger' },
  { value: 'severe', fallback: 'Severe', tone: 'border-danger/30 bg-danger/10 text-danger' },
  { value: 'moderate', fallback: 'Moderate', tone: 'border-warning/30 bg-warning/10 text-warning' },
  { value: 'minor', fallback: 'Minor', tone: 'border-info/30 bg-info/10 text-info' },
];

/** Multi-select chips for the alert-severity threshold. Toggling rebuilds the
 *  `types` array sent on subscribe; deselecting all disables the Enable button. */
function SeverityPicker({
  value,
  onChange,
  t,
}: {
  value: string[];
  onChange: (next: string[]) => void;
  t: ReturnType<typeof useTranslations>;
}) {
  const toggle = (v: string) =>
    onChange(value.includes(v) ? value.filter((x) => x !== v) : [...value, v]);

  return (
    <div className="flex flex-wrap gap-2">
      {SEVERITY_OPTIONS.map((opt) => {
        const active = value.includes(opt.value);
        const key = `push.severity.${opt.value}`;
        const label = t.has(key as never) ? t(key as never) : opt.fallback;
        return (
          <button
            key={opt.value}
            type="button"
            onClick={() => toggle(opt.value)}
            aria-pressed={active}
            className={[
              'rounded-pill border px-3 py-1.5 text-fluid-xs font-semibold transition-colors',
              active ? opt.tone : 'border-white/10 bg-white/[0.03] text-muted-fg hover:bg-white/[0.06]',
            ].join(' ')}
          >
            {label}
          </button>
        );
      })}
    </div>
  );
}
