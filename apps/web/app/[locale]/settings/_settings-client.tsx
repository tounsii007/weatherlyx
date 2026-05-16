'use client';

import { useRouter } from 'next/navigation';
import { useParams } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { useTheme } from 'next-themes';
import { useEffect, useState } from 'react';

import { PushOptIn } from '@/components/PushOptIn';
import { useUi } from '@/lib/store';

export interface SettingsClientProps {
  apiBaseUrl: string;
}

type TempUnit = 'c' | 'f';
type WindUnit = 'kmh' | 'mph' | 'ms';
type PressureUnit = 'hpa' | 'inhg' | 'mmhg';

const LOCALES = ['en', 'de', 'fr', 'ar', 'es', 'it', 'tr', 'hi', 'zh', 'pt'] as const;

export function SettingsClient({ apiBaseUrl }: SettingsClientProps) {
  const t = useTranslations();
  const router = useRouter();
  const params = useParams<{ locale: string }>();
  const { theme, setTheme, resolvedTheme } = useTheme();
  const units = useUi((s) => s.units);
  const setUnits = useUi((s) => s.setUnits);
  const favorites = useUi((s) => s.favorites);

  // Avoid the hydration mismatch warning next-themes is known for.
  // The "set state in effect with no deps" pattern is exactly what the
  // next-themes docs recommend; the new react-hooks rule is overcautious
  // for this specific use-case.
  const [mounted, setMounted] = useState(false);
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { setMounted(true); }, []);

  // The default place for push notifications: first favorite, else 0
  // (sentinel for "device geolocation" handled server-side).
  const defaultPlaceId = favorites[0]?.id ?? 0;

  const onLocaleChange = (next: string) => {
    if (!params?.locale || next === params.locale) return;
    // Drop the current locale prefix and replace with the target.
    const path = typeof window !== 'undefined' ? window.location.pathname : `/${params.locale}`;
    const withoutLocale = path.replace(new RegExp(`^/${params.locale}(?=/|$)`), '') || '/';
    router.push(`/${next}${withoutLocale}`);
  };

  return (
    <div className="space-y-6">
      <Section title={t.has('settings.units') ? t('settings.units') : 'Units'}>
        <SegmentedRow
          label={t.has('settings.temperature') ? t('settings.temperature') : 'Temperature'}
          value={units.temperature}
          onChange={(v) => setUnits({ temperature: v as TempUnit })}
          options={[
            { value: 'c', label: '°C' },
            { value: 'f', label: '°F' },
          ]}
        />
        <SegmentedRow
          label={t.has('settings.wind') ? t('settings.wind') : 'Wind'}
          value={units.wind}
          onChange={(v) => setUnits({ wind: v as WindUnit })}
          options={[
            { value: 'kmh', label: 'km/h' },
            { value: 'mph', label: 'mph' },
            { value: 'ms',  label: 'm/s' },
          ]}
        />
        <SegmentedRow
          label={t.has('settings.pressure') ? t('settings.pressure') : 'Pressure'}
          value={units.pressure}
          onChange={(v) => setUnits({ pressure: v as PressureUnit })}
          options={[
            { value: 'hpa',  label: 'hPa' },
            { value: 'inhg', label: 'inHg' },
            { value: 'mmhg', label: 'mmHg' },
          ]}
        />
      </Section>

      <Section title={t.has('settings.appearance') ? t('settings.appearance') : 'Appearance'}>
        <SegmentedRow
          label={t.has('settings.theme') ? t('settings.theme') : 'Theme'}
          value={mounted ? (theme ?? 'system') : 'system'}
          onChange={(v) => setTheme(v)}
          options={[
            { value: 'light',  label: t.has('settings.themeLight') ? t('settings.themeLight') : 'Light' },
            { value: 'dark',   label: t.has('settings.themeDark') ? t('settings.themeDark') : 'Dark' },
            { value: 'system', label: t.has('settings.themeSystem') ? t('settings.themeSystem') : 'System' },
          ]}
        />
        {mounted ? (
          <p className="text-xs opacity-50 mt-1">
            {t.has('settings.themeActive')
              ? t('settings.themeActive', { theme: resolvedTheme ?? '—' })
              : `Currently rendering: ${resolvedTheme ?? '—'}`}
          </p>
        ) : null}
      </Section>

      <Section title={t.has('settings.language') ? t('settings.language') : 'Language'}>
        <select
          value={params?.locale ?? 'en'}
          onChange={(e) => onLocaleChange(e.target.value)}
          aria-label={t.has('settings.language') ? t('settings.language') : 'Language'}
          className="w-full rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-sm focus:outline-none focus-visible:ring-2 focus-visible:ring-primary"
        >
          {LOCALES.map((l) => (
            <option key={l} value={l}>{l}</option>
          ))}
        </select>
      </Section>

      <Section title={t.has('settings.notifications') ? t('settings.notifications') : 'Notifications'}>
        <PushOptIn placeId={defaultPlaceId} apiBaseUrl={apiBaseUrl} />
      </Section>
    </div>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="rounded-2xl border border-white/10 bg-card/40 p-4 space-y-3">
      <h2 className="text-sm font-semibold uppercase tracking-wide opacity-70">{title}</h2>
      <div className="space-y-2">{children}</div>
    </section>
  );
}

interface SegmentedRowProps<V extends string> {
  label: string;
  value: V;
  onChange: (v: V) => void;
  options: ReadonlyArray<{ value: V; label: string }>;
}

function SegmentedRow<V extends string>({ label, value, onChange, options }: SegmentedRowProps<V>) {
  return (
    <div className="flex items-center justify-between gap-3">
      <span className="text-sm opacity-90">{label}</span>
      <div role="radiogroup" aria-label={label} className="inline-flex rounded-full bg-white/5 p-0.5">
        {options.map((o) => {
          const active = o.value === value;
          return (
            <button
              key={o.value}
              type="button"
              role="radio"
              aria-checked={active}
              onClick={() => onChange(o.value)}
              className={
                'rounded-full px-3 py-1 text-xs font-medium transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-primary ' +
                (active ? 'bg-primary text-primary-fg' : 'opacity-70 hover:opacity-100')
              }
            >
              {o.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}
