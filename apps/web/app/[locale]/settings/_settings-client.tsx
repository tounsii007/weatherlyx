'use client';

import { SectionHeader, SegmentedControl, Surface } from '@weatherlyx/ui';
import { Languages } from 'lucide-react';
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

const LOCALE_LABELS: Record<(typeof LOCALES)[number], string> = {
  en: 'English',
  de: 'Deutsch',
  fr: 'Français',
  es: 'Español',
  it: 'Italiano',
  pt: 'Português',
  tr: 'Türkçe',
  ar: 'العربية',
  hi: 'हिन्दी',
  zh: '中文',
};

/**
 * SettingsClient — interactive controls for units, theme, language, push.
 *
 * Wraps four animated SegmentedControls (temperature/wind/pressure/theme) and
 * the language picker + PushOptIn card.  Each section is a Surface tier-2
 * card to match the visual rhythm of the home + city pages.
 */
export function SettingsClient({ apiBaseUrl }: SettingsClientProps) {
  const t = useTranslations();
  const router = useRouter();
  const params = useParams<{ locale: string }>();
  const { theme, setTheme, resolvedTheme } = useTheme();
  const units = useUi((s) => s.units);
  const setUnits = useUi((s) => s.setUnits);
  const favorites = useUi((s) => s.favorites);

  // Avoid the hydration mismatch warning next-themes is known for.
  // Recommended pattern in the next-themes docs.
  const [mounted, setMounted] = useState(false);
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { setMounted(true); }, []);

  const defaultPlaceId = favorites[0]?.id ?? 0;

  const onLocaleChange = (next: string) => {
    if (!params?.locale || next === params.locale) return;
    const path = typeof window !== 'undefined' ? window.location.pathname : `/${params.locale}`;
    const withoutLocale = path.replace(new RegExp(`^/${params.locale}(?=/|$)`), '') || '/';
    router.push(`/${next}${withoutLocale}`);
  };

  return (
    <div className="space-y-6">
      {/* Units */}
      <Surface tier="2" radius="2xl" className="p-5">
        <SectionHeader title={t.has('settings.units') ? t('settings.units') : 'Units'} />
        <div className="space-y-4">
          <Row label={t.has('settings.temperature') ? t('settings.temperature') : 'Temperature'}>
            <SegmentedControl
              ariaLabel="Temperature"
              size="sm"
              value={units.temperature}
              onChange={(v) => setUnits({ temperature: v as TempUnit })}
              options={[
                { value: 'c', label: '°C' },
                { value: 'f', label: '°F' },
              ]}
            />
          </Row>
          <Row label={t.has('settings.wind') ? t('settings.wind') : 'Wind'}>
            <SegmentedControl
              ariaLabel="Wind"
              size="sm"
              value={units.wind}
              onChange={(v) => setUnits({ wind: v as WindUnit })}
              options={[
                { value: 'kmh', label: 'km/h' },
                { value: 'mph', label: 'mph' },
                { value: 'ms',  label: 'm/s' },
              ]}
            />
          </Row>
          <Row label={t.has('settings.pressure') ? t('settings.pressure') : 'Pressure'}>
            <SegmentedControl
              ariaLabel="Pressure"
              size="sm"
              value={units.pressure}
              onChange={(v) => setUnits({ pressure: v as PressureUnit })}
              options={[
                { value: 'hpa',  label: 'hPa' },
                { value: 'inhg', label: 'inHg' },
                { value: 'mmhg', label: 'mmHg' },
              ]}
            />
          </Row>
        </div>
      </Surface>

      {/* Appearance */}
      <Surface tier="2" radius="2xl" className="p-5">
        <SectionHeader title={t.has('settings.appearance') ? t('settings.appearance') : 'Appearance'} />
        <Row label={t.has('settings.theme') ? t('settings.theme') : 'Theme'}>
          <SegmentedControl
            ariaLabel="Theme"
            size="sm"
            value={mounted ? (theme ?? 'system') : 'system'}
            onChange={(v) => setTheme(v)}
            options={[
              { value: 'light',  label: t.has('settings.themeLight') ? t('settings.themeLight') : 'Light' },
              { value: 'dark',   label: t.has('settings.themeDark') ? t('settings.themeDark') : 'Dark' },
              { value: 'system', label: t.has('settings.themeSystem') ? t('settings.themeSystem') : 'System' },
            ]}
          />
        </Row>
        {mounted && (
          <p className="mt-3 text-fluid-xs text-muted-fg">
            {t.has('settings.themeActive')
              ? t('settings.themeActive', { theme: resolvedTheme ?? '—' })
              : `Currently rendering: ${resolvedTheme ?? '—'}`}
          </p>
        )}
      </Surface>

      {/* Language */}
      <Surface tier="2" radius="2xl" className="p-5">
        <SectionHeader title={t.has('settings.language') ? t('settings.language') : 'Language'} />
        <div className="relative">
          <Languages
            aria-hidden
            className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-fg"
          />
          <select
            value={params?.locale ?? 'en'}
            onChange={(e) => onLocaleChange(e.target.value)}
            aria-label={t.has('settings.language') ? t('settings.language') : 'Language'}
            className="w-full appearance-none rounded-xl border border-white/10 bg-surface-1/80 pl-10 pr-3 py-2.5 text-fluid-sm text-fg outline-none transition-colors focus:border-weather/50 focus:shadow-glow-sm"
          >
            {LOCALES.map((l) => (
              <option key={l} value={l} className="bg-card text-fg">
                {LOCALE_LABELS[l]}
              </option>
            ))}
          </select>
        </div>
      </Surface>

      {/* Notifications */}
      <Surface tier="2" radius="2xl" className="p-5">
        <SectionHeader
          title={t.has('settings.notifications') ? t('settings.notifications') : 'Notifications'}
        />
        <PushOptIn placeId={defaultPlaceId} apiBaseUrl={apiBaseUrl} />
      </Surface>
    </div>
  );
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
      <span className="text-fluid-sm text-fg/90">{label}</span>
      {children}
    </div>
  );
}
