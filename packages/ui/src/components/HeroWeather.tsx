'use client';

import {
  fmtTemp,
  type CurrentWeather as Current,
  type Units,
} from '@weatherlyx/shared';
import { MapPin } from 'lucide-react';

import { cn } from '../cn';
import { MotionDiv } from '../motion';

import { TempDisplay } from './TempDisplay';
import { WeatherIcon } from './WeatherIcon';

export interface HeroWeatherProps {
  current: Current;
  placeName: string;
  /** Sub-label, e.g. "Berlin, Germany · 14:32" — kept generic so caller formats it */
  subtitle?: string;
  /** Translated condition phrase, e.g. "Partly cloudy" */
  conditionLabel: string;
  units: Units;
  locale: string;
  feelsLikeLabel: string;
  className?: string;
}

/**
 * HeroWeather — the giant headline card on the home + city pages.
 *
 * Layout
 * ------
 * Wide screens (sm+): two columns — left = place + temp + feels-like; right =
 *   floating icon with a soft weather-glow halo.
 * Phones: stacked, icon shrinks and centers above the temperature.
 *
 * Visual depth comes from three layered effects:
 *   1. Radial weather-tinted gradient at the top
 *   2. Glass card shell (already provided by .glass)
 *   3. Subtle film grain overlay (.grain)
 */
export function HeroWeather({
  current,
  placeName,
  subtitle,
  conditionLabel,
  units,
  locale,
  feelsLikeLabel,
  className,
}: HeroWeatherProps) {
  const temp = Number(fmtTemp(current.temperature, units, locale).replace(/[^\d-]/g, ''));
  const feels = Number(fmtTemp(current.feelsLike, units, locale).replace(/[^\d-]/g, ''));
  const unitSuffix = fmtTemp(current.temperature, units, locale).replace(/[\d-]/g, '').trim();

  return (
    <MotionDiv
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
      className={cn(
        'relative overflow-hidden rounded-3xl glass grain',
        'p-6 sm:p-8',
        className,
      )}
    >
      {/* Weather-tinted radial halo */}
      <div
        aria-hidden
        className="pointer-events-none absolute -right-24 -top-24 h-72 w-72 rounded-full bg-weather-glow opacity-40 blur-3xl animate-pulse-glow"
      />
      <div
        aria-hidden
        className="pointer-events-none absolute -bottom-32 -left-16 h-72 w-72 rounded-full bg-weather opacity-15 blur-3xl"
      />

      <div className="relative grid grid-cols-1 sm:grid-cols-[1fr_auto] items-end gap-6">
        <div className="min-w-0">
          <div className="inline-flex items-center gap-1.5 rounded-pill border border-white/10 bg-white/5 px-3 py-1 text-fluid-xs text-fg/80 backdrop-blur-glass-subtle">
            <MapPin className="h-3.5 w-3.5" aria-hidden />
            <span className="truncate">{placeName}</span>
          </div>
          {subtitle && (
            <div className="mt-2 text-fluid-sm text-muted-fg">{subtitle}</div>
          )}

          <div className="mt-4">
            <TempDisplay
              value={temp}
              unit={unitSuffix || '°'}
              size="hero"
              feelsLike={feels}
              feelsLikeLabel={feelsLikeLabel}
            />
          </div>

          <div className="mt-4 inline-flex items-center gap-2 rounded-pill bg-weather/15 px-3 py-1.5 text-fluid-sm font-medium text-weather">
            <span className="h-1.5 w-1.5 rounded-full bg-weather animate-pulse" />
            {conditionLabel}
          </div>
        </div>

        {/* Big weather icon with halo */}
        <div className="relative grid place-items-center pb-2 sm:pb-0">
          <div className="absolute inset-0 rounded-full bg-weather/20 blur-2xl animate-float" />
          <WeatherIcon
            code={current.condition}
            className="relative h-32 w-32 sm:h-40 sm:w-40 text-weather drop-shadow-[0_0_24px_hsl(var(--weather-glow)/0.5)]"
            strokeWidth={1.25}
          />
        </div>
      </div>
    </MotionDiv>
  );
}
