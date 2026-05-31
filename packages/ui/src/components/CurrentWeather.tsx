'use client';

import { fmtTemp, fmtWind, fmtPrecip, type CurrentWeather as Current, type Units } from '@weatherlyx/shared';
import { useReducedMotion } from 'framer-motion';

import { MotionDiv } from '../motion';

import { GlassCard } from './GlassCard';
import { WeatherIcon } from './WeatherIcon';

export interface CurrentWeatherProps {
  current: Current;
  placeName: string;
  units: Units;
  locale: string;
  /** translator: t('weather.feelsLike', { value }) */
  t: (key: string, vars?: Record<string, string | number>) => string;
}

export function CurrentWeather({ current, placeName, units, locale, t }: CurrentWeatherProps) {
  const reduce = useReducedMotion() ?? false;
  return (
    <GlassCard size="lg" tone={current.isDay ? 'warm' : 'cool'} className="relative text-card-fg">
      {/* Weather-accent aura — a soft radial bloom behind the hero number that
          retints with the active condition (via --weather-glow). Sits under the
          content so it reads as ambient light, not a shape. */}
      <div
        aria-hidden
        className="pointer-events-none absolute -left-10 -top-16 h-56 w-56 rounded-full opacity-70 blur-3xl"
        style={{ background: 'radial-gradient(circle, hsl(var(--weather-glow) / 0.28), transparent 70%)' }}
      />
      <div className="relative flex items-start justify-between gap-6">
        <div>
          <div className="text-sm/6 uppercase tracking-widest opacity-70">{placeName}</div>
          <MotionDiv
            initial={reduce ? false : { opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={reduce ? { duration: 0 } : { duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
            className="mt-2 font-display text-7xl tabular-nums leading-none drop-shadow-[0_0_24px_hsl(var(--weather-glow)/0.35)]"
          >
            {fmtTemp(current.temperature, units, locale)}
          </MotionDiv>
          <div className="mt-2 text-base opacity-80">
            {t('weather.feelsLike', { value: fmtTemp(current.feelsLike, units, locale) })}
          </div>
        </div>
        {/* Icon drifts up + fades on mount so the card feels alive on load. */}
        <MotionDiv
          initial={reduce ? false : { opacity: 0, y: -6, scale: 0.94 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={reduce ? { duration: 0 } : { duration: 0.55, delay: 0.08, ease: [0.22, 1, 0.36, 1] }}
        >
          <WeatherIcon
            code={current.condition}
            className="h-20 w-20 text-weather drop-shadow-[0_0_18px_hsl(var(--weather-glow)/0.55)]"
            strokeWidth={1.25}
          />
        </MotionDiv>
      </div>

      <div className="relative mt-6 grid grid-cols-3 gap-3 text-sm">
        <Stat reduce={reduce} index={0} label={t('weather.wind')}
              value={current.windSpeed != null ? fmtWind(current.windSpeed, units, locale) : '—'} />
        <Stat reduce={reduce} index={1} label={t('weather.humidity')}
              value={`${Math.round(current.humidity)}%`} />
        <Stat reduce={reduce} index={2} label={t('weather.precipitation')}
              value={current.precipitationMm != null ? fmtPrecip(current.precipitationMm, units, locale) : '—'} />
      </div>
    </GlassCard>
  );
}

function Stat({ label, value, index, reduce }: { label: string; value: string; index: number; reduce: boolean }) {
  return (
    <MotionDiv
      initial={reduce ? false : { opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={reduce ? { duration: 0 } : { duration: 0.4, delay: 0.14 + index * 0.06, ease: [0.22, 1, 0.36, 1] }}
      className="rounded-xl border border-white/8 bg-white/5 px-3 py-2 backdrop-blur-glass-subtle transition-colors duration-flow hover:border-weather/30 hover:bg-weather-soft"
    >
      <div className="opacity-60">{label}</div>
      <div className="mt-1 text-base font-medium tabular-nums">{value}</div>
    </MotionDiv>
  );
}
