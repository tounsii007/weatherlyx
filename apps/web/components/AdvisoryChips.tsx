'use client';

import type { CurrentWeather, Units } from '@weatherlyx/shared';
import { Flame, Snowflake, Sun, Wind } from 'lucide-react';
import { useTranslations } from 'next-intl';

interface AdvisoryChipsProps {
  current: CurrentWeather;
  units: Units;
}

/** Convert a Celsius value to whatever the user has selected so threshold
 *  comparisons stay accurate regardless of how the number is displayed. */
function toC(value: number, _u: Units): number {
  // We always normalise on the backend to °C in the `current` payload, so
  // no conversion needed here — accept Units to keep call-sites symmetric.
  return value;
}

interface Advisory {
  key: string;
  label: string;
  hint?: string;
  icon: React.ReactNode;
  /** Tailwind classes for the pill (border + bg + text). */
  chrome: string;
}

/**
 * AdvisoryChips — small horizontal row of advisory pills surfaced under the
 * hero when current conditions cross health/safety thresholds.
 *
 * Each advisory is independent: extreme heat, extreme cold, very high UV,
 * and strong wind can all fire at once and stack visually so the user sees
 * everything important at a glance.
 */
export function AdvisoryChips({ current, units }: AdvisoryChipsProps) {
  const t = useTranslations();
  const advisories: Advisory[] = [];
  const tempC = toC(current.temperature, units);
  const feelsC = toC(current.feelsLike, units);

  if (tempC >= 35 || feelsC >= 40) {
    advisories.push({
      key: 'heat',
      label: t.has('advisories.heat') ? t('advisories.heat' as never) : 'Extreme heat',
      hint: t.has('advisories.heat.hint')
        ? t('advisories.heat.hint' as never)
        : 'Hydrate often, avoid direct sun.',
      icon: <Flame className="h-3.5 w-3.5" aria-hidden />,
      chrome: 'border-danger/30 bg-danger/15 text-danger',
    });
  } else if (tempC <= -15 || feelsC <= -20) {
    advisories.push({
      key: 'cold',
      label: t.has('advisories.cold') ? t('advisories.cold' as never) : 'Extreme cold',
      hint: t.has('advisories.cold.hint')
        ? t('advisories.cold.hint' as never)
        : 'Cover exposed skin — frostbite risk.',
      icon: <Snowflake className="h-3.5 w-3.5" aria-hidden />,
      chrome: 'border-info/30 bg-info/15 text-info',
    });
  }

  if (current.uvIndex != null && current.uvIndex >= 8) {
    advisories.push({
      key: 'uv',
      label: t.has('advisories.uv') ? t('advisories.uv' as never) : 'Very high UV',
      hint: `UV ${Math.round(current.uvIndex)} — ${t.has('advisories.uv.hint') ? t('advisories.uv.hint' as never) : 'wear SPF 30+ and shade up.'}`,
      icon: <Sun className="h-3.5 w-3.5" aria-hidden />,
      chrome: 'border-warning/30 bg-warning/15 text-warning',
    });
  }

  if (current.windSpeed != null && current.windSpeed >= 60) {
    advisories.push({
      key: 'wind',
      label: t.has('advisories.wind') ? t('advisories.wind' as never) : 'Strong wind',
      hint: `${Math.round(current.windSpeed)} km/h${current.windGust ? ` · gusts ${Math.round(current.windGust)}` : ''}`,
      icon: <Wind className="h-3.5 w-3.5" aria-hidden />,
      chrome: 'border-warning/30 bg-warning/15 text-warning',
    });
  }

  if (advisories.length === 0) return null;

  return (
    <div className="flex flex-wrap items-center gap-2">
      {advisories.map((a) => (
        <span
          key={a.key}
          title={a.hint}
          className={[
            'inline-flex items-center gap-1.5 rounded-pill border px-2.5 py-1',
            'text-[11px] font-medium leading-none',
            a.chrome,
          ].join(' ')}
        >
          {a.icon}
          <span>{a.label}</span>
          {a.hint && <span className="hidden text-fg/60 sm:inline">· {a.hint}</span>}
        </span>
      ))}
    </div>
  );
}
