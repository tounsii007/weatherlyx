'use client';

import { Button, Surface, useToast } from '@weatherlyx/ui';
import { Bell, BellOff, CalendarDays, CloudRain, Moon, Thermometer, TriangleAlert } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useEffect, useState, type ComponentType } from 'react';

import { disablePush, enablePush, readPushState, type PushState } from '@/lib/push';

export interface PushOptInProps {
  placeId: number;
  apiBaseUrl: string;
  /** Optional bearer token if the visitor is logged in. */
  authToken?: string;
}

/** The non-severity sender categories. Each maps to a value in the
 *  subscription `types[]` the matching worker filters on. Labels resolve from
 *  `push.type.<value>.{label,desc}`; the English copy here is the no-i18n
 *  fallback. */
const EXTRA_TYPES: ReadonlyArray<{
  value: 'daily' | 'rain' | 'tempswing';
  icon: ComponentType<{ className?: string; 'aria-hidden'?: boolean }>;
  label: string;
  desc: string;
}> = [
  { value: 'daily', icon: CalendarDays, label: 'Daily summary', desc: 'A morning forecast for this place.' },
  { value: 'rain', icon: CloudRain, label: 'Rain starting', desc: 'A heads-up minutes before rain begins.' },
  { value: 'tempswing', icon: Thermometer, label: 'Big temperature change', desc: 'When tomorrow swings sharply warmer or colder.' },
];

/**
 * PushOptIn — soft-prompt CTA + preference panel for weather push notifications.
 *
 * Critical UX rule: never auto-trigger `Notification.requestPermission()`
 * on page load.  Browser permission UIs treat that as the #1 dark-pattern
 * and surface an instant "denied" the majority of the time.  This card
 * explains the value first; the actual prompt only fires after an
 * explicit click on the Enable button.
 *
 * Beyond the severe-weather severity threshold, the prompt lets the user pick
 * which notification *types* they want — daily summary, rain-starting, big
 * temperature change — plus an optional quiet-hours window. All selections are
 * composed into the subscription `types[]` (+ quiet hours) sent to the backend.
 *
 * State machine
 * -------------
 *   loading      → nothing rendered (avoids layout pop)
 *   unsupported  → nothing rendered (browser can't handle web push)
 *   prompt       → CTA card with preferences + Enable button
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
  // Master toggle for the severe-weather alert family. When on, the chosen
  // severities below are added to the subscription `types`.
  const [severeOn, setSevereOn] = useState(true);
  // Which alert severities to receive (only relevant while `severeOn`).
  const [severities, setSeverities] = useState<string[]>(['severe', 'extreme']);
  // Which non-severity sender types are enabled.
  const [extras, setExtras] = useState<Record<string, boolean>>({ daily: false, rain: false, tempswing: false });
  // Optional quiet-hours window (local hours). Off by default.
  const [quietOn, setQuietOn] = useState(false);
  const [quietFrom, setQuietFrom] = useState(22);
  const [quietTo, setQuietTo] = useState(7);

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

  /** Compose the subscription `types[]` from the panel selections. */
  function composeTypes(): string[] {
    const out: string[] = [];
    if (severeOn) out.push(...severities);
    for (const e of EXTRA_TYPES) if (extras[e.value]) out.push(e.value);
    return out;
  }

  const selectedTypes = composeTypes();
  const nothingSelected = selectedTypes.length === 0;

  async function onEnable() {
    setBusy(true);
    setError(null);
    const quiet = quietOn ? { quietFrom, quietTo } : {};
    const out = await enablePush(
      authToken !== undefined
        ? { apiBaseUrl, placeId, authToken, types: selectedTypes, ...quiet }
        : { apiBaseUrl, placeId, types: selectedTypes, ...quiet },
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

      <div className="relative mt-4 space-y-3">
        <div className="text-[11px] font-semibold uppercase tracking-[0.16em] text-muted-fg">
          {t.has('push.typesLabel') ? t('push.typesLabel') : 'Notify me about'}
        </div>

        {/* Severe weather — master toggle + severity threshold when on. */}
        <TypeToggleRow
          icon={TriangleAlert}
          iconTone="bg-danger/15 text-danger"
          label={tt('push.type.severe.label', 'Severe weather')}
          desc={tt('push.type.severe.desc', 'Thunder, snow and wind warnings for this place.')}
          checked={severeOn}
          onToggle={() => setSevereOn((v) => !v)}
        >
          {severeOn && (
            <div className="mt-3">
              <div className="mb-2 text-[10px] font-semibold uppercase tracking-[0.14em] text-muted-fg">
                {t.has('push.severityLabel') ? t('push.severityLabel') : 'Minimum severity'}
              </div>
              <SeverityPicker value={severities} onChange={setSeverities} t={t} />
            </div>
          )}
        </TypeToggleRow>

        {/* The three sender categories. */}
        {EXTRA_TYPES.map((e) => (
          <TypeToggleRow
            key={e.value}
            icon={e.icon}
            iconTone="bg-weather/15 text-weather"
            label={tt(`push.type.${e.value}.label`, e.label)}
            desc={tt(`push.type.${e.value}.desc`, e.desc)}
            checked={!!extras[e.value]}
            onToggle={() => setExtras((m) => ({ ...m, [e.value]: !m[e.value] }))}
          />
        ))}

        {/* Quiet hours — optional local window during which sends are muted. */}
        <TypeToggleRow
          icon={Moon}
          iconTone="bg-info/15 text-info"
          label={tt('push.quiet.label', 'Quiet hours')}
          desc={tt('push.quiet.desc', 'Pause notifications during a local time window.')}
          checked={quietOn}
          onToggle={() => setQuietOn((v) => !v)}
        >
          {quietOn && (
            <QuietHoursRange
              from={quietFrom}
              to={quietTo}
              onFrom={setQuietFrom}
              onTo={setQuietTo}
              fromLabel={tt('push.quiet.from', 'From')}
              toLabel={tt('push.quiet.to', 'To')}
            />
          )}
        </TypeToggleRow>
      </div>

      <div className="mt-4 flex justify-end gap-2">
        <Button
          variant="weather"
          size="md"
          onClick={onEnable}
          loading={busy}
          disabled={nothingSelected}
        >
          {busy
            ? t.has('push.enabling') ? t('push.enabling') : 'Enabling…'
            : t.has('push.enable') ? t('push.enable') : 'Enable alerts'}
        </Button>
      </div>
    </Surface>
  );
}

/** A labelled notification-type row: icon + title/description on the leading
 *  edge, a switch-style toggle on the trailing edge, and optional revealed
 *  detail (severity chips / quiet-hours pickers) below. */
function TypeToggleRow({
  icon: Icon,
  iconTone,
  label,
  desc,
  checked,
  onToggle,
  children,
}: {
  icon: ComponentType<{ className?: string; 'aria-hidden'?: boolean }>;
  iconTone: string;
  label: string;
  desc: string;
  checked: boolean;
  onToggle: () => void;
  children?: React.ReactNode;
}) {
  return (
    <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-3">
      <div className="flex items-start gap-3">
        <span className={['mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-full', iconTone].join(' ')}>
          <Icon aria-hidden className="h-4 w-4" />
        </span>
        <div className="min-w-0 flex-1">
          <div className="text-fluid-sm font-semibold tracking-tight-x">{label}</div>
          <p className="text-fluid-xs text-muted-fg">{desc}</p>
        </div>
        <Switch checked={checked} onToggle={onToggle} label={label} />
      </div>
      {children}
    </div>
  );
}

/** Accessible switch built on a real checkbox role. Colour comes from the
 *  `weather` accent token (on) / a muted track (off); the knob slides under
 *  `transition-transform`, which Tailwind disables under reduced-motion. */
function Switch({
  checked,
  onToggle,
  label,
}: {
  checked: boolean;
  onToggle: () => void;
  label: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={onToggle}
      className={[
        'relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border transition-colors',
        checked ? 'border-weather/40 bg-weather/70' : 'border-white/15 bg-white/10',
      ].join(' ')}
    >
      <span
        className={[
          'inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform',
          checked ? 'translate-x-6' : 'translate-x-1',
        ].join(' ')}
      />
    </button>
  );
}

/** Two hour pickers (0–23) for the quiet-hours window, with a short caption.
 *  Values are local hours; the backend interprets `from > to` as wrapping past
 *  midnight. */
function QuietHoursRange({
  from,
  to,
  onFrom,
  onTo,
  fromLabel,
  toLabel,
}: {
  from: number;
  to: number;
  onFrom: (h: number) => void;
  onTo: (h: number) => void;
  fromLabel: string;
  toLabel: string;
}) {
  return (
    <div className="mt-3 flex items-end gap-3">
      <HourSelect label={fromLabel} value={from} onChange={onFrom} />
      <span aria-hidden className="pb-2 text-muted-fg">→</span>
      <HourSelect label={toLabel} value={to} onChange={onTo} />
    </div>
  );
}

function HourSelect({
  label,
  value,
  onChange,
}: {
  label: string;
  value: number;
  onChange: (h: number) => void;
}) {
  return (
    <label className="flex flex-col gap-1">
      <span className="text-[10px] font-semibold uppercase tracking-[0.14em] text-muted-fg">{label}</span>
      <select
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="rounded-lg border border-white/10 bg-white/[0.04] px-2.5 py-1.5 text-fluid-sm text-fg outline-none focus-visible:ring-2 focus-visible:ring-weather/50"
      >
        {Array.from({ length: 24 }, (_, h) => (
          <option key={h} value={h}>
            {String(h).padStart(2, '0')}:00
          </option>
        ))}
      </select>
    </label>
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
 *  severity slice of the composed `types` array. */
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
