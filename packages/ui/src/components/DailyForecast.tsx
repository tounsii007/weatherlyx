'use client';

import { fmtPrecip, fmtTemp, fmtWind, type DailyPoint, type Units } from '@weatherlyx/shared';
import { ChevronDown, Droplets, Sun, Sunrise, Sunset, Wind } from 'lucide-react';
import { useState } from 'react';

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
  // Track which day's expanded panel is open. Single-open accordion so
  // visited days don't pile up vertically and push the next section off-screen.
  const [openIdx, setOpenIdx] = useState<number | null>(null);

  if (days.length === 0) return null;

  const min = Math.min(...days.map((d) => d.temperatureMin));
  const max = Math.max(...days.map((d) => d.temperatureMax));
  const range = Math.max(1, max - min);
  const timeFmt = new Intl.DateTimeFormat(locale, { hour: '2-digit', minute: '2-digit' });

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
          const heavyWind = d.windSpeedMax != null && d.windSpeedMax >= 35;
          // Show precipitation volume next to the % chip when it's a
          // meaningful amount (≥ 1 mm). Below that, the percentage alone
          // carries enough information without crowding the row.
          const rainText = (() => {
            const p = d.precipitationProbability != null
              ? `${Math.round(d.precipitationProbability)}%`
              : '';
            const mm = d.precipitationMm != null && d.precipitationMm >= 1
              ? ` · ${fmtPrecip(d.precipitationMm, units, locale)}`
              : '';
            return `${p}${mm}`;
          })();

          const isOpen = openIdx === i;
          return (
            <MotionDiv
              key={d.date}
              initial={{ opacity: 0, x: -8 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ duration: 0.32, delay: 0.04 * i, ease: [0.22, 1, 0.36, 1] }}
            >
              <li className={cn(isWeekend && 'bg-weather/[0.04]')}>
                <button
                  type="button"
                  onClick={() => setOpenIdx(isOpen ? null : i)}
                  aria-expanded={isOpen}
                  className={cn(
                    'grid w-full grid-cols-[100px_28px_1fr_120px_24px] items-center gap-3 px-4 py-3 text-left transition-colors duration-swift',
                    'hover:bg-white/3 focus-visible:bg-white/4 outline-none',
                  )}
                >
                  <div className="min-w-0">
                    <div className={cn(
                      'text-fluid-sm font-semibold leading-tight',
                      i === 0 ? 'text-weather' : 'text-fg',
                    )}>
                      {label}
                    </div>
                    <div className="mt-0.5 flex flex-wrap gap-x-1.5 gap-y-0 text-[10px] tabular-nums leading-tight">
                      {showRain && (
                        <span className="inline-flex items-center gap-0.5 text-info">
                          <Droplets className="h-2.5 w-2.5" aria-hidden />
                          {rainText}
                        </span>
                      )}
                      {heavyWind && (
                        <span className="inline-flex items-center gap-0.5 text-warning">
                          <Wind className="h-2.5 w-2.5" aria-hidden />
                          {fmtWind(d.windSpeedMax ?? 0, units, locale)}
                        </span>
                      )}
                    </div>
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

                  <ChevronDown
                    aria-hidden
                    className={cn(
                      'h-4 w-4 text-muted-fg transition-transform duration-swift',
                      isOpen && 'rotate-180',
                    )}
                  />
                </button>

                {/* Expanded detail panel. Reveals the auxiliary stats that
                    would otherwise crowd the compact row. */}
                <MotionDiv
                  initial={false}
                  animate={isOpen ? { height: 'auto', opacity: 1 } : { height: 0, opacity: 0 }}
                  transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
                  className="overflow-hidden"
                >
                  <div className="grid grid-cols-2 gap-3 px-4 pb-3 pt-1 sm:grid-cols-4">
                    <DetailStat
                      icon={<Sunrise className="h-3.5 w-3.5" aria-hidden />}
                      label="Sunrise"
                      value={d.sunrise ? timeFmt.format(new Date(d.sunrise)) : '—'}
                    />
                    <DetailStat
                      icon={<Sunset className="h-3.5 w-3.5" aria-hidden />}
                      label="Sunset"
                      value={d.sunset ? timeFmt.format(new Date(d.sunset)) : '—'}
                    />
                    <DetailStat
                      icon={<Wind className="h-3.5 w-3.5" aria-hidden />}
                      label="Wind max"
                      value={d.windSpeedMax != null ? fmtWind(d.windSpeedMax, units, locale) : '—'}
                    />
                    <DetailStat
                      icon={<Sun className="h-3.5 w-3.5" aria-hidden />}
                      label="UV max"
                      value={d.uvIndexMax != null ? `${Math.round(d.uvIndexMax)}` : '—'}
                    />
                    <DetailStat
                      icon={<Droplets className="h-3.5 w-3.5" aria-hidden />}
                      label="Precip total"
                      value={d.precipitationMm != null ? fmtPrecip(d.precipitationMm, units, locale) : '—'}
                    />
                    {d.precipitationProbability != null && (
                      <DetailStat
                        icon={<Droplets className="h-3.5 w-3.5" aria-hidden />}
                        label="Rain chance"
                        value={`${Math.round(d.precipitationProbability)}%`}
                      />
                    )}
                  </div>
                </MotionDiv>
              </li>
            </MotionDiv>
          );
        })}
      </ul>
    </div>
  );
}

/** Single key-value pair rendered inside the expanded daily-row panel. */
function DetailStat({
  icon, label, value,
}: { icon: React.ReactNode; label: string; value: string }) {
  return (
    <div className="rounded-lg bg-white/4 p-2">
      <div className="inline-flex items-center gap-1 text-[10px] uppercase tracking-[0.12em] text-muted-fg">
        {icon}
        <span>{label}</span>
      </div>
      <div className="mt-0.5 text-fluid-sm font-semibold tabular-nums leading-tight text-fg">
        {value}
      </div>
    </div>
  );
}
