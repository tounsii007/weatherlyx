'use client';

import {
  fmtPrecip,
  fmtTemp,
  fmtWind,
  type DailyPoint,
  type HourlyPoint,
  type Units,
} from '@weatherlyx/shared';
import { useReducedMotion } from 'framer-motion';
import { ChevronDown, Droplets, Sun, Sunrise, Sunset, Wind } from 'lucide-react';
import { useMemo, useState } from 'react';

import { cn } from '../cn';
import { MotionDiv, MotionPath } from '../motion';

import { WeatherIcon } from './WeatherIcon';

export interface DailyForecastProps {
  days: DailyPoint[];
  units: Units;
  locale: string;
  todayLabel?: string;
  tomorrowLabel?: string;
  /** Optional hourly series spanning the same horizon as `days`. When present,
   *  each expanded day renders a compact hourly temperature mini-strip for that
   *  date. Backward-compatible: omit it and the strip is simply not shown. */
  hourly?: HourlyPoint[];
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
  hourly,
  className,
}: DailyForecastProps) {
  // Track which day's expanded panel is open. Single-open accordion so
  // visited days don't pile up vertically and push the next section off-screen.
  const [openIdx, setOpenIdx] = useState<number | null>(null);
  const reduce = useReducedMotion() ?? false;

  // Bucket the hourly series by calendar date (the leading `YYYY-MM-DD` of each
  // ISO timestamp) so an expanded day can pull just its own hours in O(1). Both
  // the daily `date` and the hourly `time` originate from the same provider
  // response, so the date prefixes line up for the bulk of each day; the one or
  // two timezone-boundary hours that skew into a neighbour are imperceptible in
  // a sparkline. Recomputed only when the hourly array identity changes.
  const hoursByDate = useMemo(() => {
    const map = new Map<string, HourlyPoint[]>();
    for (const h of hourly ?? []) {
      const key = h.time.slice(0, 10);
      const bucket = map.get(key);
      if (bucket) bucket.push(h);
      else map.set(key, [h]);
    }
    return map;
  }, [hourly]);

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
          const prob = d.precipitationProbability;
          const showRain = prob != null && prob > 0;
          // Show precipitation volume next to the % chip when it's a
          // meaningful amount (≥ 1 mm). Below that, the percentage alone
          // carries enough information without crowding the row.
          const rainText = (() => {
            const p = prob != null ? `${Math.round(prob)}%` : '';
            const mm = d.precipitationMm != null && d.precipitationMm >= 1
              ? ` · ${fmtPrecip(d.precipitationMm, units, locale)}`
              : '';
            return `${p}${mm}`;
          })();
          const heavyWind = d.windSpeedMax != null && d.windSpeedMax >= 35;
          // UV worth surfacing only when it reaches "moderate" (≥3); below that
          // the value is noise (and 0 all night), so we hide it.
          const showUv = d.uvIndexMax != null && d.uvIndexMax >= 3;

          // Hours that fall on this date — drives the expanded mini-strip. Need
          // at least a few points for the sparkline to read as a curve; below
          // that (e.g. the far end of the horizon where hourly runs out) we
          // simply omit it.
          const dayHours = hoursByDate.get(d.date) ?? [];
          const showHourly = dayHours.length >= 3;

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
                    'grid w-full grid-cols-[96px_28px_1fr_132px_24px] items-center gap-3 px-4 py-3 text-left transition-colors duration-swift',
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
                    <div className="mt-0.5 flex min-h-[12px] flex-wrap gap-x-1.5 gap-y-0 text-[10px] tabular-nums leading-tight">
                      {showRain ? (
                        <span className="inline-flex items-center gap-0.5 text-info">
                          <Droplets className="h-2.5 w-2.5" aria-hidden />
                          {rainText}
                        </span>
                      ) : (
                        <span className="text-muted-fg/70">Dry</span>
                      )}
                    </div>
                  </div>

                  <WeatherIcon code={d.condition} className="h-5 w-5 text-fg/80" strokeWidth={1.5} />

                  <div className="flex flex-col justify-center gap-1.5">
                    <div className="relative h-1.5 rounded-pill bg-white/8 shadow-[inset_0_1px_1px_hsl(var(--bg)/0.45)]">
                      {/* Token-driven cool→warm→hot gradient (info→warning→danger)
                          grows in from its low-temp anchor on reveal. */}
                      <MotionDiv
                        className="absolute h-full rounded-pill bg-gradient-to-r from-info via-warning to-danger shadow-[0_0_8px_-2px_hsl(var(--weather-glow)/0.6)]"
                        style={{ left: `${left}%` }}
                        initial={reduce ? false : { width: 0, opacity: 0 }}
                        animate={{ width: `${width}%`, opacity: 1 }}
                        transition={reduce ? { duration: 0 } : { duration: 0.5, delay: 0.04 * i + 0.1, ease: [0.22, 1, 0.36, 1] }}
                      />
                      {/* Min/max endpoint caps — a cool dot at the low and a warm,
                          glowing dot at the high anchor where the day's range lands. */}
                      <MotionDiv
                        className="absolute top-1/2 h-2 w-2 -translate-x-1/2 -translate-y-1/2 rounded-pill bg-info ring-1 ring-white/30"
                        style={{ left: `${left}%` }}
                        initial={reduce ? false : { scale: 0, opacity: 0 }}
                        animate={{ scale: 1, opacity: 1 }}
                        transition={reduce ? { duration: 0 } : { duration: 0.3, delay: 0.04 * i + 0.28, ease: [0.22, 1, 0.36, 1] }}
                      />
                      <MotionDiv
                        className="absolute top-1/2 h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rounded-pill bg-danger ring-1 ring-white/30 shadow-[0_0_8px_hsl(var(--weather-glow)/0.7)]"
                        style={{ left: `${left + width}%` }}
                        initial={reduce ? false : { scale: 0, opacity: 0 }}
                        animate={{ scale: 1, opacity: 1 }}
                        transition={reduce ? { duration: 0 } : { type: 'spring', stiffness: 320, damping: 20, delay: 0.04 * i + 0.34 }}
                      />
                    </div>
                    {/* Thin precip-probability indicator — fills proportionally to
                        the day's rain chance. Stays a quiet track when dry so the
                        temperature bar above keeps the visual lead. */}
                    <div
                      className="h-[3px] overflow-hidden rounded-pill bg-white/6"
                      {...(prob != null ? { title: `${Math.round(prob)}% chance of precipitation` } : {})}
                    >
                      <MotionDiv
                        className="h-full rounded-pill bg-info/70"
                        initial={reduce ? false : { width: 0 }}
                        animate={{ width: `${Math.round(prob ?? 0)}%` }}
                        transition={reduce ? { duration: 0 } : { duration: 0.5, delay: 0.04 * i + 0.2, ease: [0.22, 1, 0.36, 1] }}
                      />
                    </div>
                  </div>

                  <div className="flex flex-col items-end gap-0.5">
                    <div className="flex justify-end gap-3 text-fluid-sm tabular-nums leading-none">
                      <span className="text-muted-fg">{fmtTemp(d.temperatureMin, units, locale)}</span>
                      <span className="font-semibold text-fg">{fmtTemp(d.temperatureMax, units, locale)}</span>
                    </div>
                    {(d.windSpeedMax != null || showUv) && (
                      <div className="flex items-center justify-end gap-2 text-[10px] tabular-nums leading-none text-muted-fg">
                        {d.windSpeedMax != null && (
                          <span className={cn('inline-flex items-center gap-0.5', heavyWind && 'text-warning')}>
                            <Wind className="h-2.5 w-2.5" aria-hidden />
                            {fmtWind(d.windSpeedMax, units, locale)}
                          </span>
                        )}
                        {showUv && (
                          <span className="inline-flex items-center gap-0.5">
                            <Sun className="h-2.5 w-2.5" aria-hidden />
                            UV {Math.round(d.uvIndexMax ?? 0)}
                          </span>
                        )}
                      </div>
                    )}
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

                  {/* Hourly temperature mini-strip for this date. Only mounted
                      while open so its sweep-in plays on expand and we skip the
                      sparkline math for collapsed rows. */}
                  {isOpen && showHourly && (
                    <HourlyMiniStrip
                      hours={dayHours}
                      units={units}
                      locale={locale}
                      reduce={reduce}
                    />
                  )}
                </MotionDiv>
              </li>
            </MotionDiv>
          );
        })}
      </ul>
    </div>
  );
}

/**
 * HourlyMiniStrip — a compact temperature sparkline for a single day, drawn as
 * a token-coloured area + line with a few hour ticks beneath. Self-scales to
 * the day's own min/max so the curve uses the full height.
 */
function HourlyMiniStrip({
  hours,
  units,
  locale,
  reduce,
}: {
  hours: HourlyPoint[];
  units: Units;
  locale: string;
  reduce: boolean;
}) {
  // Down-sample to a stable, readable point count regardless of 1h vs 15-min
  // source resolution. Keep the first and last so the curve spans the day.
  const pts = useMemo(() => downsample(hours, 12), [hours]);
  if (pts.length < 2) return null;

  const temps = pts.map((p) => p.temperature);
  const lo = Math.min(...temps);
  const hi = Math.max(...temps);
  const span = Math.max(1, hi - lo);

  const W = 100;
  const H = 28;
  const PAD = 2;
  const innerW = W - PAD * 2;
  const innerH = H - PAD * 2;
  const x = (i: number) => PAD + (pts.length === 1 ? innerW / 2 : (i / (pts.length - 1)) * innerW);
  const y = (temp: number) => PAD + innerH - ((temp - lo) / span) * innerH;

  const linePath = pts.map((p, i) => `${i === 0 ? 'M' : 'L'} ${x(i).toFixed(2)} ${y(p.temperature).toFixed(2)}`).join(' ');
  const areaPath = `${linePath} L ${x(pts.length - 1).toFixed(2)} ${H - PAD} L ${x(0).toFixed(2)} ${H - PAD} Z`;

  const hourFmt = new Intl.DateTimeFormat(locale, { hour: 'numeric' });
  // Stable, selector-safe gradient id per day (the first timestamp is unique
  // across dates). Strip non-alphanumerics so the `url(#…)` reference is valid.
  const gradientId = `daily-mini-${(pts[0]?.time ?? 'x').replace(/[^a-zA-Z0-9]/g, '')}`;

  // Index of the warmest sample — gets a small glowing cap so the day's peak
  // is legible at a glance.
  const peakIdx = temps.indexOf(hi);

  // A handful of evenly-spaced hour ticks (first, ~middle, last) for context
  // without crowding the strip. Built from the points themselves (not re-indexed)
  // so no bounds assertion is needed.
  const tickIdxs = pts.length >= 3 ? [0, Math.floor((pts.length - 1) / 2), pts.length - 1] : [0, pts.length - 1];
  const tickPoints = tickIdxs
    .map((idx) => pts[idx])
    .filter((p): p is HourlyPoint => p !== undefined);

  return (
    <div className="px-4 pb-3 pt-1">
      <div className="mb-1 flex items-center justify-between text-[10px] uppercase tracking-[0.12em] text-muted-fg">
        <span>Hourly</span>
        <span className="tabular-nums">
          {fmtTemp(lo, units, locale)} – {fmtTemp(hi, units, locale)}
        </span>
      </div>
      <div className="rounded-lg bg-white/4 px-2 pb-1 pt-1.5">
        <svg
          viewBox={`0 0 ${W} ${H}`}
          preserveAspectRatio="none"
          className="h-9 w-full overflow-visible"
          role="img"
          aria-label="Hourly temperature trend for this day"
        >
          <defs>
            <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="hsl(var(--weather-accent))" stopOpacity="0.35" />
              <stop offset="100%" stopColor="hsl(var(--weather-accent))" stopOpacity="0" />
            </linearGradient>
          </defs>
          <path d={areaPath} fill={`url(#${gradientId})`} stroke="none" />
          {/* Stroke draws itself in on expand via pathLength. */}
          <MotionPath
            d={linePath}
            fill="none"
            stroke="hsl(var(--weather-accent))"
            strokeWidth={1.5}
            strokeLinecap="round"
            strokeLinejoin="round"
            vectorEffect="non-scaling-stroke"
            initial={reduce ? false : { pathLength: 0, opacity: 0.4 }}
            animate={{ pathLength: 1, opacity: 1 }}
            transition={reduce ? { duration: 0 } : { duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
          />
          {peakIdx >= 0 && (
            <circle
              cx={x(peakIdx)}
              cy={y(hi)}
              r={1.6}
              fill="hsl(var(--weather-accent))"
              vectorEffect="non-scaling-stroke"
            />
          )}
        </svg>
        <div className="mt-0.5 flex justify-between text-[9px] tabular-nums text-muted-fg/70">
          {tickPoints.map((p) => (
            <span key={p.time}>{hourFmt.format(new Date(p.time))}</span>
          ))}
        </div>
      </div>
    </div>
  );
}

/** Evenly pick at most `target` points from a series, always keeping the ends. */
function downsample<T>(arr: T[], target: number): T[] {
  if (arr.length <= target) return arr;
  const step = (arr.length - 1) / (target - 1);
  const out: T[] = [];
  for (let i = 0; i < target; i++) {
    const item = arr[Math.round(i * step)];
    if (item !== undefined) out.push(item);
  }
  return out;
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
