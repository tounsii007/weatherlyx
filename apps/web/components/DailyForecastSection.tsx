'use client';

import type { DailyPoint, HourlyPoint, Units } from '@weatherlyx/shared';
import { DailyForecast, SectionHeader } from '@weatherlyx/ui';
import { ChevronDown, ChevronUp } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';

const COLLAPSED = 7;

/**
 * DailyForecastSection — the daily list with a 7 ⇄ 14 day expand toggle.
 *
 * The backend always ships the full 14-day horizon (free on Open-Meteo), so
 * revealing the rest is a pure client-side slice — no refetch, no spinner.
 */
export function DailyForecastSection({
  days,
  units,
  locale,
  hourly,
}: {
  days: DailyPoint[];
  units: Units;
  locale: string;
  /** Forwarded to DailyForecast to power the per-day hourly mini-strip. */
  hourly?: HourlyPoint[];
}) {
  const t = useTranslations();
  const [expanded, setExpanded] = useState(false);
  const canExpand = days.length > COLLAPSED;
  const shown = expanded || !canExpand ? days : days.slice(0, COLLAPSED);

  return (
    <section>
      <SectionHeader
        eyebrow={`${shown.length} days`}
        title={t('forecast.daily', { n: shown.length })}
        action={
          canExpand ? (
            <button
              type="button"
              onClick={() => setExpanded((e) => !e)}
              className="flex items-center gap-1 rounded-pill border border-white/10 bg-white/5 px-3 py-1.5 text-fluid-xs font-semibold text-fg/80 transition-colors hover:bg-white/10"
              aria-expanded={expanded}
            >
              {expanded ? `${COLLAPSED} days` : `${days.length} days`}
              {expanded ? (
                <ChevronUp className="h-3.5 w-3.5" aria-hidden />
              ) : (
                <ChevronDown className="h-3.5 w-3.5" aria-hidden />
              )}
            </button>
          ) : undefined
        }
      />
      <DailyForecast
        days={shown}
        units={units}
        locale={locale}
        todayLabel={t('forecast.today')}
        tomorrowLabel={t('forecast.tomorrow')}
        {...(hourly ? { hourly } : {})}
      />
    </section>
  );
}
