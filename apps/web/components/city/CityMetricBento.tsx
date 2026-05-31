'use client';

import type { CurrentWeather as CurrentWx, DailyPoint, HourlyPoint, Units } from '@weatherlyx/shared';
import { fmtDistance, fmtPrecip, fmtPressure, fmtTemp, fmtWind } from '@weatherlyx/shared';
import { cn, MetricCard, MotionSpan } from '@weatherlyx/ui';
import { useReducedMotion } from 'framer-motion';
import { ArrowDown, ArrowUp, CloudRain, Droplets, Eye, Gauge, Minus, Navigation, Sun, Thermometer, Wind } from 'lucide-react';
import type { useTranslations } from 'next-intl';

import {
  dayLengthLabel,
  peakUvHour,
  pressureTrend,
  trendLabel,
  uvHint,
  uvTone,
  visibilityCategory,
  type PressureTrend,
} from './weather-helpers';

interface CityMetricBentoProps {
  current: CurrentWx;
  daily?: DailyPoint | undefined;
  /** Hourly series — drives the pressure trend and the UV peak-hour hint. */
  hourly?: HourlyPoint[] | undefined;
  units: Units;
  locale: string;
  t: ReturnType<typeof useTranslations>;
}

export function CityMetricBento({ current, daily, hourly, units, locale, t }: CityMetricBentoProps) {
  const sunrise = daily?.sunrise ? new Date(daily.sunrise) : null;
  const sunset = daily?.sunset ? new Date(daily.sunset) : null;
  const timeFmt = new Intl.DateTimeFormat(locale, { hour: '2-digit', minute: '2-digit' });

  const gusty =
    current.windGust != null && current.windSpeed != null &&
    current.windGust > current.windSpeed * 1.15;
  const windAside = gusty ? `gusts ${fmtWind(current.windGust!, units, locale)}` : undefined;

  const trend = pressureTrend(current.pressure, hourly);
  const uvPeak = peakUvHour(hourly, locale);
  const feelsDelta = Math.round(current.feelsLike - current.temperature);
  const precipTotal = daily?.precipitationMm ?? current.precipitationMm;

  const feelsLikeLabel =
    t('weather.feelsLike', { value: '' }).replace(/\s*{?value}?\s*/, '').trim() || 'Feels like';
  const dayLengthWord = t.has('weather.dayLength') ? t('weather.dayLength' as never) : 'Day length';

  return (
    // Asymmetric bento — the two richest tiles (wind + feels-like) span two
    // columns and carry an inline visual, giving the grid hierarchy + rhythm.
    // Collapses to full-width wide tiles on the 2-col mobile grid.
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:auto-rows-fr sm:gap-4 lg:grid-cols-4">
      <MetricCard
        label={t('weather.wind')}
        value={current.windSpeed != null ? fmtWind(current.windSpeed, units, locale) : '—'}
        aside={windAside}
        hint={current.windDirection?.cardinal}
        icon={
          current.windDirection
            ? <WindArrow degrees={current.windDirection.degrees} />
            : <Wind className="h-4 w-4" aria-hidden />
        }
        tone="info"
        delay={0.02}
        live
        featured
        visual={<WindCompass direction={current.windDirection} gust={windAside} />}
      />
      <MetricCard
        label={t('weather.humidity')}
        value={`${Math.round(current.humidity)}%`}
        hint={current.dewPoint != null
          ? `dew ${fmtTemp(current.dewPoint, units, locale)}`
          : undefined}
        icon={<Droplets className="h-4 w-4" aria-hidden />}
        progress={current.humidity / 100}
        tone="weather"
        delay={0.06}
      />
      <MetricCard
        label={t('weather.uv')}
        value={current.uvIndex != null ? String(Math.round(current.uvIndex)) : '—'}
        aside={current.uvIndex != null ? uvHint(current.uvIndex) : undefined}
        hint={uvPeak ? `peak ${uvPeak.value} · ${uvPeak.time}` : undefined}
        icon={<Sun className="h-4 w-4" aria-hidden />}
        progress={current.uvIndex != null ? Math.min(1, current.uvIndex / 11) : undefined}
        tone={uvTone(current.uvIndex)}
        delay={0.10}
      />
      <MetricCard
        label={t('weather.pressure')}
        value={current.pressure != null ? fmtPressure(current.pressure, units, locale) : '—'}
        hint={trend ? trendLabel(trend, t) : undefined}
        icon={<TrendIcon trend={trend} />}
        tone={trend === 'falling' ? 'warning' : trend === 'rising' ? 'success' : 'neutral'}
        delay={0.14}
      />
      <MetricCard
        label={t('weather.visibility')}
        value={current.visibilityKm != null ? fmtDistance(current.visibilityKm, units, locale) : '—'}
        hint={visibilityCategory(current.visibilityKm)}
        icon={<Eye className="h-4 w-4" aria-hidden />}
        tone="neutral"
        delay={0.18}
      />
      <MetricCard
        label={feelsLikeLabel}
        value={fmtTemp(current.feelsLike, units, locale)}
        aside={feelsDelta !== 0 ? `${feelsDelta > 0 ? '+' : ''}${feelsDelta}°` : undefined}
        hint={`actual ${fmtTemp(current.temperature, units, locale)}`}
        icon={<Thermometer className="h-4 w-4" aria-hidden />}
        tone={feelsDelta >= 3 ? 'warning' : feelsDelta <= -3 ? 'info' : 'neutral'}
        delay={0.22}
        featured
        visual={
          <FeelsLikeBar
            actualLabel={fmtTemp(current.temperature, units, locale)}
            feelsLabel={fmtTemp(current.feelsLike, units, locale)}
            delta={feelsDelta}
          />
        }
      />
      <MetricCard
        label={t('weather.precipitation')}
        value={precipTotal != null ? fmtPrecip(precipTotal, units, locale) : '—'}
        hint={daily?.precipitationProbability != null
          ? `${Math.round(daily.precipitationProbability)}% chance`
          : undefined}
        icon={<CloudRain className="h-4 w-4" aria-hidden />}
        tone="info"
        delay={0.26}
      />
      {sunrise && sunset && (
        <MetricCard
          label={dayLengthWord}
          value={dayLengthLabel(sunrise, sunset)}
          hint={`${timeFmt.format(sunrise)} – ${timeFmt.format(sunset)}`}
          icon={<Sun className="h-4 w-4" aria-hidden />}
          tone="warning"
          delay={0.30}
        />
      )}
    </div>
  );
}

/** Compass needle pointing downwind (degrees is the "from" bearing → +180°). */
function WindArrow({ degrees }: { degrees: number }) {
  const reduce = useReducedMotion() ?? false;
  const rotate = (degrees + 180) % 360;
  return (
    <MotionSpan
      className="grid h-4 w-4 place-items-center"
      initial={reduce ? false : { rotate: rotate - 24, opacity: 0 }}
      animate={{ rotate, opacity: 1 }}
      transition={reduce ? { duration: 0 } : { type: 'spring', stiffness: 220, damping: 18 }}
      aria-hidden
    >
      <Navigation className="h-4 w-4 fill-current" strokeWidth={1.5} />
    </MotionSpan>
  );
}

function TrendIcon({ trend }: { trend: PressureTrend | null }) {
  if (trend === 'rising') return <ArrowUp className="h-4 w-4" aria-hidden />;
  if (trend === 'falling') return <ArrowDown className="h-4 w-4" aria-hidden />;
  if (trend === 'steady') return <Minus className="h-4 w-4" aria-hidden />;
  return <Gauge className="h-4 w-4" aria-hidden />;
}

/** Inline compass dial for the featured wind tile — cardinal ticks + a needle
 *  pointing downwind, with the cardinal letters and gust callout alongside. */
function WindCompass({
  direction,
  gust,
}: {
  direction: CurrentWx['windDirection'];
  gust?: string | undefined;
}) {
  const reduce = useReducedMotion() ?? false;
  const rotate = direction != null ? (direction.degrees + 180) % 360 : 0;
  const needleProps = reduce
    ? { animate: { rotate } }
    : {
        initial: { rotate: rotate - 30 },
        animate: { rotate },
        transition: { type: 'spring' as const, stiffness: 180, damping: 18 },
      };
  return (
    <div className="flex items-center gap-3">
      <div className="relative grid h-14 w-14 shrink-0 place-items-center rounded-full border border-white/10 bg-white/5">
        {(['N', 'E', 'S', 'W'] as const).map((c, i) => (
          <span
            key={c}
            aria-hidden
            className="absolute text-[8px] font-semibold uppercase leading-none text-muted-fg"
            style={
              i === 0 ? { top: 3 }
                : i === 1 ? { right: 3 }
                : i === 2 ? { bottom: 3 }
                : { left: 3 }
            }
          >
            {c}
          </span>
        ))}
        <MotionSpan className="grid place-items-center text-weather" aria-hidden {...needleProps}>
          <Navigation className="h-5 w-5 fill-current" strokeWidth={1.5} />
        </MotionSpan>
      </div>
      <div className="min-w-0">
        <div className="font-display text-fluid-lg leading-none text-fg">
          {direction?.cardinal ?? '—'}
        </div>
        <div className="mt-1 truncate text-fluid-xs text-muted-fg">
          {gust ?? (direction != null ? `${Math.round(direction.degrees)}°` : 'No data')}
        </div>
      </div>
    </div>
  );
}

/** Inline actual→felt comparison track for the featured feels-like tile. The
 *  tinted segment length encodes the magnitude of the delta (clamped at ~10°). */
function FeelsLikeBar({
  actualLabel,
  feelsLabel,
  delta,
}: {
  actualLabel: string;
  feelsLabel: string;
  delta: number;
}) {
  const reduce = useReducedMotion() ?? false;
  const mag = Math.min(1, Math.abs(delta) / 10);
  const tone =
    delta >= 3 ? 'bg-warning text-warning'
      : delta <= -3 ? 'bg-info text-info'
      : 'bg-weather text-weather';
  return (
    <div>
      <div className="flex items-baseline justify-between text-fluid-xs text-muted-fg">
        <span className="tabular-nums">{actualLabel}</span>
        <span className="tabular-nums text-fg/80">{feelsLabel}</span>
      </div>
      <div className="mt-1.5 h-1 overflow-visible rounded-pill bg-white/8">
        <MotionSpan
          className={cn('relative block h-full rounded-pill', tone)}
          initial={reduce ? false : { scaleX: 0 }}
          animate={{ scaleX: Math.max(0.12, mag) }}
          style={{ transformOrigin: 'left' }}
          transition={reduce ? { duration: 0 } : { type: 'spring', stiffness: 160, damping: 22 }}
        >
          <span
            aria-hidden
            className="absolute right-0 top-1/2 h-1.5 w-1.5 -translate-y-1/2 rounded-full bg-current opacity-80 shadow-[0_0_8px_currentColor]"
          />
        </MotionSpan>
      </div>
    </div>
  );
}
