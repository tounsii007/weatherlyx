import type { CurrentWeather as CurrentWx, DailyPoint, Units } from '@weatherlyx/shared';
import { fmtPrecip, fmtWind } from '@weatherlyx/shared';
import { MetricCard } from '@weatherlyx/ui';
import { Droplets, Eye, Gauge, Sun, Wind } from 'lucide-react';
import type { useTranslations } from 'next-intl';

import { uvHint, uvTone } from './weather-helpers';

interface CityMetricBentoProps {
  current: CurrentWx;
  daily?: DailyPoint | undefined;
  units: Units;
  locale: string;
  t: ReturnType<typeof useTranslations>;
}

export function CityMetricBento({ current, daily, units, locale, t }: CityMetricBentoProps) {
  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
      <MetricCard
        label={t('weather.wind')}
        value={current.windSpeed != null ? fmtWind(current.windSpeed, units, locale) : '—'}
        hint={current.windDirection ? current.windDirection.cardinal : undefined}
        icon={<Wind className="h-4 w-4" aria-hidden />}
        tone="info"
        delay={0.02}
        live
      />
      <MetricCard
        label={t('weather.humidity')}
        value={`${Math.round(current.humidity)}%`}
        icon={<Droplets className="h-4 w-4" aria-hidden />}
        progress={current.humidity / 100}
        tone="weather"
        delay={0.06}
      />
      <MetricCard
        label={t('weather.uv')}
        value={current.uvIndex != null ? String(Math.round(current.uvIndex)) : '—'}
        hint={uvHint(current.uvIndex)}
        icon={<Sun className="h-4 w-4" aria-hidden />}
        progress={current.uvIndex != null ? Math.min(1, current.uvIndex / 11) : undefined}
        tone={uvTone(current.uvIndex)}
        delay={0.10}
      />
      <MetricCard
        label={t('weather.pressure')}
        value={current.pressure != null ? `${Math.round(current.pressure)} hPa` : '—'}
        icon={<Gauge className="h-4 w-4" aria-hidden />}
        tone="neutral"
        delay={0.14}
      />
      <MetricCard
        label={t('weather.visibility')}
        value={current.visibilityKm != null ? `${current.visibilityKm.toFixed(0)} km` : '—'}
        icon={<Eye className="h-4 w-4" aria-hidden />}
        tone="neutral"
        delay={0.18}
      />
      <MetricCard
        label={t('weather.precipitation')}
        value={current.precipitationMm != null ? fmtPrecip(current.precipitationMm, units, locale) : '—'}
        hint={daily?.precipitationProbability != null
          ? `${Math.round(daily.precipitationProbability)}% chance`
          : undefined}
        icon={<Droplets className="h-4 w-4" aria-hidden />}
        tone="info"
        delay={0.22}
      />
    </div>
  );
}
