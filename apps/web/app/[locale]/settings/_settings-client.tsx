'use client';

import { usePremium } from '@weatherlyx/api';
import {
  Button, MotionDiv, MotionSpan, SectionHeader, SegmentedControl, Surface,
} from '@weatherlyx/ui';
import { AnimatePresence, useReducedMotion } from 'framer-motion';
import { BadgeCheck, ChevronDown, Languages, Monitor, Moon, Sparkles, Sun } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useParams } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { useTheme } from 'next-themes';
import { useEffect, useState, type ReactNode } from 'react';

import { PremiumBadge } from '@/components/PremiumBadge';
import { PushOptIn } from '@/components/PushOptIn';
import { useApi } from '@/lib/api-context';
import { useUi } from '@/lib/store';

export interface SettingsClientProps {
  apiBaseUrl: string;
}

type TempUnit = 'c' | 'f';
type WindUnit = 'kmh' | 'mph' | 'ms';
type PressureUnit = 'hpa' | 'inhg' | 'mmhg';

/** Aurora Deep settle — shared with the rest of the app's reveals. */
const springSoft = { type: 'spring', stiffness: 320, damping: 26, mass: 0.7 } as const;
/** Tight pop for glyph swaps (theme icon). */
const popSpring = { type: 'spring', stiffness: 420, damping: 22, mass: 0.6 } as const;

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

  const reduce = useReducedMotion() ?? false;
  const activeTheme = mounted ? (theme ?? 'system') : 'system';

  return (
    <div className="space-y-6">
      {/* Premium / upgrade */}
      <Section index={0} reduce={reduce}>
        <PremiumSection locale={params?.locale ?? 'en'} />
      </Section>

      {/* Units */}
      <Section index={1} reduce={reduce}>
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
      </Section>

      {/* Appearance */}
      <Section index={2} reduce={reduce}>
        <SectionHeader title={t.has('settings.appearance') ? t('settings.appearance') : 'Appearance'} />
        <Row label={t.has('settings.theme') ? t('settings.theme') : 'Theme'}>
          <div className="flex items-center gap-2.5">
            {/* Live glyph that swaps with a spring pop as the theme changes —
                a small, satisfying confirmation the toggle registered. */}
            <ThemeGlyph theme={activeTheme} reduce={reduce} />
            <SegmentedControl
              ariaLabel="Theme"
              size="sm"
              value={activeTheme}
              onChange={(v) => setTheme(v)}
              options={[
                { value: 'light',  label: t.has('settings.themeLight') ? t('settings.themeLight') : 'Light' },
                { value: 'dark',   label: t.has('settings.themeDark') ? t('settings.themeDark') : 'Dark' },
                { value: 'system', label: t.has('settings.themeSystem') ? t('settings.themeSystem') : 'System' },
              ]}
            />
          </div>
        </Row>
        {mounted && (
          <AnimatePresence mode="wait" initial={false}>
            <MotionDiv
              key={resolvedTheme ?? '—'}
              initial={reduce ? false : { opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={reduce ? { opacity: 0 } : { opacity: 0, y: -4 }}
              transition={reduce ? { duration: 0.15 } : { duration: 0.26, ease: [0.22, 1, 0.36, 1] }}
              className="mt-3 text-fluid-xs text-muted-fg"
            >
              {t.has('settings.themeActive')
                ? t('settings.themeActive', { theme: resolvedTheme ?? '—' })
                : `Currently rendering: ${resolvedTheme ?? '—'}`}
            </MotionDiv>
          </AnimatePresence>
        )}
      </Section>

      {/* Language */}
      <Section index={3} reduce={reduce}>
        <SectionHeader title={t.has('settings.language') ? t('settings.language') : 'Language'} />
        <div className="group relative">
          <Languages
            aria-hidden
            className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-fg transition-colors duration-swift group-focus-within:text-weather"
          />
          <select
            value={params?.locale ?? 'en'}
            onChange={(e) => onLocaleChange(e.target.value)}
            aria-label={t.has('settings.language') ? t('settings.language') : 'Language'}
            className="w-full appearance-none rounded-xl border border-white/10 bg-surface-1/80 pl-10 pr-9 py-2.5 text-fluid-sm text-fg outline-none transition-[color,background-color,border-color,box-shadow] duration-swift hover:border-white/20 focus:border-weather/50 focus:shadow-glow-sm"
          >
            {LOCALES.map((l) => (
              <option key={l} value={l} className="bg-card text-fg">
                {LOCALE_LABELS[l]}
              </option>
            ))}
          </select>
          {/* Custom caret nudges down on focus so the native control feels themed. */}
          <ChevronDown
            aria-hidden
            className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-fg transition-[color,transform] duration-swift group-focus-within:text-weather group-focus-within:translate-y-0"
          />
        </div>
      </Section>

      {/* Notifications */}
      <Section index={4} reduce={reduce}>
        <SectionHeader
          title={t.has('settings.notifications') ? t('settings.notifications') : 'Notifications'}
        />
        <PushOptIn placeId={defaultPlaceId} apiBaseUrl={apiBaseUrl} />
      </Section>
    </div>
  );
}

/**
 * PremiumSection — settings entry point for the subscription.
 *
 * Shows the user's current state from {@link usePremium}: a confirmation row
 * when already premium, otherwise a short pitch with an "Upgrade" button that
 * routes to the dedicated /upgrade page. Anonymous users see the upgrade CTA
 * too (the upgrade flow prompts sign-in at checkout). Colours are token-driven.
 */
function PremiumSection({ locale }: { locale: string }) {
  const t = useTranslations();
  const router = useRouter();
  const api = useApi();
  const { premium, isLoading } = usePremium(api);

  if (premium) {
    return (
      <div className="flex items-center gap-3">
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-2xl bg-success/15 text-success">
          <BadgeCheck className="h-5 w-5" strokeWidth={1.75} aria-hidden />
        </span>
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <h3 className="font-display text-fluid-base font-semibold">
              {t.has('premium.activeTitle') ? t('premium.activeTitle') : 'Premium active'}
            </h3>
            <PremiumBadge />
          </div>
          <p className="text-fluid-xs text-muted-fg">
            {t.has('premium.activeBody')
              ? t('premium.activeBody')
              : 'Thanks for supporting WeatherlyX. All premium features are unlocked.'}
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-wrap items-center gap-4">
      <span className="grid h-10 w-10 shrink-0 place-items-center rounded-2xl bg-weather/15 text-weather">
        <Sparkles className="h-5 w-5" strokeWidth={1.75} aria-hidden />
      </span>
      <div className="min-w-0 flex-1">
        <h3 className="font-display text-fluid-base font-semibold">
          {t.has('premium.title') ? t('premium.title') : 'Go Premium'}
        </h3>
        <p className="text-fluid-xs text-muted-fg">
          {t.has('paywall.subtitle')
            ? t('paywall.subtitle')
            : 'Plan around the weather with pro-grade tools.'}
        </p>
      </div>
      <Button
        variant="weather"
        onClick={() => router.push(`/${locale}/upgrade`)}
        disabled={isLoading}
      >
        {t.has('paywall.upgrade') ? t('paywall.upgrade') : 'Upgrade'}
      </Button>
    </div>
  );
}

/**
 * Section — a settings card that springs up on mount with a small stagger so
 * the four groups cascade into place instead of popping in flat.  Pure entrance
 * polish; collapses to a static card under reduced motion.
 */
function Section({
  index, reduce, children,
}: { index: number; reduce: boolean; children: ReactNode }) {
  return (
    <MotionDiv
      initial={reduce ? false : { opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      transition={reduce ? { duration: 0 } : { ...springSoft, delay: 0.05 * index }}
      className="will-change-transform"
    >
      <Surface tier="2" radius="2xl" className="p-5">
        {children}
      </Surface>
    </MotionDiv>
  );
}

/**
 * ThemeGlyph — sun / moon / monitor that cross-fades with a spring pop whenever
 * the selected theme changes.  Mirrors the active SegmentedControl value so the
 * toggle gets a tactile, glanceable confirmation.
 */
function ThemeGlyph({ theme, reduce }: { theme: string; reduce: boolean }) {
  const Icon = theme === 'light' ? Sun : theme === 'dark' ? Moon : Monitor;
  return (
    <span className="relative grid h-7 w-7 shrink-0 place-items-center rounded-full bg-weather/12 text-weather ring-1 ring-inset ring-weather/20">
      <AnimatePresence mode="wait" initial={false}>
        <MotionSpan
          key={theme}
          className="absolute inset-0 grid place-items-center"
          initial={reduce ? false : { opacity: 0, scale: 0.4, rotate: -30 }}
          animate={{ opacity: 1, scale: 1, rotate: 0 }}
          exit={reduce ? { opacity: 0 } : { opacity: 0, scale: 0.4, rotate: 30 }}
          transition={reduce ? { duration: 0.15 } : popSpring}
        >
          <Icon aria-hidden className="h-4 w-4" />
        </MotionSpan>
      </AnimatePresence>
    </span>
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
