'use client';

import { fmtTemp, type DailyPoint, type Units } from '@weatherlyx/shared';
import { Droplets } from 'lucide-react';

import { cn } from '../cn';
import { MotionDiv } from '../motion';

import { WeatherIcon } from './WeatherIcon';

export interface DailyForecastProps {
  days: DailyPoint[];
  units: Units;
  locale: string;
  todayLabel?: string;
  tomorrowLabel?: string;
  className?: string;
}

/**
 * DailyForecast — multi-day strip with normalised temperature bars.
 *
 * Improvements over the original DailyGrid:
 *   - "Today" / "Tomorrow" highlighted labels (instead of `—` for first row)
 *   - Weekend rows tinted softly (Sat/Sun)
 *   - Animated bar reveal staggered per row
 *   - Rain-probability chip under the day name when > 30%
 *   - Larger touch targets (52px row vs 40px in original)
 *   - Min/max temps split with a thin separator instead of crammed inline
 */
export function DailyForecast({
  days,
  units,
  locale,
  todayLabel = 'Today',
  tomorrowLabel = 'Tomorrow',
  className,
}: DailyForecastProps) {
  if (days.length === 0) return null;

  const min = Math.min(...days.map((d) => d.temperatureMin));
  const max = Math.max(...days.map((d) => d.temperatureMax));
  const range = Math.max(1, max - min);

  return (
    <div
      className={cn(
        'overflow-hidden rounded-2xl border border-white/8 bg-surface-2/60 backdrop-blur-glass',
        className,
      )}
    >
      <ul role="list" className="divide-y divide-white/8">
        {days.map((d, i) => {
          const date = new Date(d.date);
          const weekday = date.getDay(); // 0 Sun, 6 Sat
          const isWeekend = weekday === 0 || weekday === 6;
          const label =
            i === 0 ? todayLabel
              : i === 1 ? tomorrowLabel
              : new Intl.DateTimeFormat(locale, { weekday: 'short' }).format(date);

          const left  = ((d.temperatureMin - min) / range) * 100;
          const width = ((d.temperatureMax - d.temperatureMin) / range) * 100;
          const showRain = d.precipitationProbability != null && d.precipitationProbability > 30;

          return (
            <MotionDiv
              key={d.date}
              initial={{ opacity: 0, x: -8 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ duration: 0.32, delay: 0.04 * i, ease: [0.22, 1, 0.36, 1] }}
            >
              <li className={cn(
                'grid grid-cols-[88px_28px_1fr_120px] items-center gap-3 px-4 py-3 transition-colors duration-swift',
                'hover:bg-white/3',
                isWeekend && 'bg-weather/[0.04]',
              )}>
                <div className="min-w-0">
                  <div className={cn(
                    'text-fluid-sm font-semibold leading-tight',
                    i === 0 ? 'text-weather' : 'text-fg',
                  )}>
                    {label}
                  </div>
                  {showRain && (
                    <div className="mt-0.5 inline-flex items-center gap-0.5 text-[10px] tabular-nums text-info">
                      <Droplets className="h-2.5 w-2.5" aria-hidden />
                      {Math.round(d.precipitationProbability ?? 0)}%
                    </div>
                  )}
                </div>

                <WeatherIcon code={d.condition} className="h-5 w-5 text-fg/80" strokeWidth={1.5} />

                <div className="relative h-1.5 rounded-pill bg-white/8">
                  <span
                    className="absolute h-full rounded-pill bg-gradient-to-r from-sky-400 via-amber-300 to-rose-400 shadow-[0_0_8px_-2px_hsl(var(--weather-glow)/0.6)]"
                    style={{ left: `${left}%`, width: `${width}%` }}
                  />
                </div>

                <div className="flex justify-end gap-3 text-fluid-sm tabular-nums">
                  <span className="text-muted-fg">{fmtTemp(d.temperatureMin, units, locale)}</span>
                  <span className="font-semibold text-fg">{fmtTemp(d.temperatureMax, units, locale)}</span>
                </div>
              </li>
            </MotionDiv>
          );
        })}
      </ul>
    </div>
  );
}
