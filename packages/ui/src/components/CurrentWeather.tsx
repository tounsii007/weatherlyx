'use client';

import { motion, type MotionProps } from 'framer-motion';
import type { ComponentType, HTMLAttributes } from 'react';
import { fmtTemp, fmtWind, fmtPrecip, type CurrentWeather as Current, type Units } from '@weatherlyx/shared';

import { GlassCard } from './GlassCard';
import { WeatherIcon } from './WeatherIcon';

// See AnimatedBackground for why this cast is needed under framer-motion 11 + React 19.
const MotionDiv = motion.div as unknown as ComponentType<HTMLAttributes<HTMLDivElement> & MotionProps>;

export interface CurrentWeatherProps {
  current: Current;
  placeName: string;
  units: Units;
  locale: string;
  /** translator: t('weather.feelsLike', { value }) */
  t: (key: string, vars?: Record<string, string | number>) => string;
}

export function CurrentWeather({ current, placeName, units, locale, t }: CurrentWeatherProps) {
  return (
    <GlassCard size="lg" tone={current.isDay ? 'warm' : 'cool'} className="text-card-fg">
      <div className="flex items-start justify-between gap-6">
        <div>
          <div className="text-sm/6 uppercase tracking-widest opacity-70">{placeName}</div>
          <MotionDiv
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
            className="mt-2 font-display text-7xl tabular-nums leading-none"
          >
            {fmtTemp(current.temperature, units, locale)}
          </MotionDiv>
          <div className="mt-2 text-base opacity-80">
            {t('weather.feelsLike', { value: fmtTemp(current.feelsLike, units, locale) })}
          </div>
        </div>
        <WeatherIcon code={current.condition} className="h-20 w-20 opacity-90" strokeWidth={1.25} />
      </div>

      <div className="mt-6 grid grid-cols-3 gap-3 text-sm">
        <Stat label={t('weather.wind')}
              value={current.windSpeed != null ? fmtWind(current.windSpeed, units, locale) : '—'} />
        <Stat label={t('weather.humidity')}
              value={`${Math.round(current.humidity)}%`} />
        <Stat label={t('weather.precipitation')}
              value={current.precipitationMm != null ? fmtPrecip(current.precipitationMm, units, locale) : '—'} />
      </div>
    </GlassCard>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl bg-white/5 px-3 py-2">
      <div className="opacity-60">{label}</div>
      <div className="mt-1 text-base font-medium tabular-nums">{value}</div>
    </div>
  );
}
