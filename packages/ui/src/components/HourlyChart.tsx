'use client';

import { fmtTemp, type HourlyPoint, type Units } from '@weatherlyx/shared';
import { Droplets, Wind } from 'lucide-react';

import { cn } from '../cn';

import { WeatherIcon } from './WeatherIcon';

export interface HourlyChartProps {
  hours: HourlyPoint[];
  units: Units;
  locale: string;
  className?: string;
  nowLabel?: string;
}

/**
 * HourlyChart — horizontal scroll of upcoming hours with a SVG temperature
 * line overlay that connects the data points.
 *
 * Each hour cell shows:
 *   - time label ("14h" or "Now")
 *   - condition icon (small)
 *   - temperature (tabular-nums)
 *   - rain chip with probability + mm when significant
 *   - wind chip when gust > 40 km/h
 *   - humidity micro-bar at the bottom (0-100%)
 *
 * The SVG path is drawn in a single absolute-positioned layer with stroke +
 * fill (subtle gradient), so the temperature trend reads at a glance without
 * needing a separate chart screen.
 */
export function HourlyChart({ hours, units, locale, className, nowLabel = 'Now' }: HourlyChartProps) {
  if (hours.length === 0) return null;
  const W = hours.length * 64;
  const H = 56;
  const min = Math.min(...hours.map((h) => h.temperature));
  const max = Math.max(...hours.map((h) => h.temperature));
  const range = Math.max(1, max - min);
  const points = hours.map((h, i) => {
    const x = i * 64 + 32;
    const y = H - ((h.temperature - min) / range) * H;
    return { x, y, t: h.temperature };
  });

  // Day-boundary markers — let the user spot where today ends and tomorrow
  // begins without counting cells. Each entry is the FIRST cell-index of a
  // new day; the divider is drawn at the left edge of that cell.
  const weekdayFmt = new Intl.DateTimeFormat(locale, { weekday: 'short' });
  const dayBoundaries: Array<{ index: number; label: string }> = [];
  for (let i = 1; i < hours.length; i++) {
    // Loop bound (i >= 1, i < hours.length) guarantees both lookups are defined,
    // but the TS type system doesn't track that through index expressions.
    const prevHour = hours[i - 1];
    const currHour = hours[i];
    if (!prevHour || !currHour) continue;
    const prev = new Date(prevHour.time);
    const curr = new Date(currHour.time);
    if (prev.toDateString() !== curr.toDateString()) {
      dayBoundaries.push({ index: i, label: weekdayFmt.format(curr) });
    }
  }

  // Smooth cardinal-like path
  const path = points
    .map((p, i, arr) => {
      if (i === 0) return `M ${p.x},${p.y}`;
      const prev = arr[i - 1];
      if (!prev) return `L ${p.x},${p.y}`;
      const cpx = (prev.x + p.x) / 2;
      return `Q ${cpx},${prev.y} ${(prev.x + p.x) / 2},${(prev.y + p.y) / 2} T ${p.x},${p.y}`;
    })
    .join(' ');

  return (
    <div className={cn('relative overflow-hidden rounded-2xl bg-surface-2/60 border border-white/8 backdrop-blur-glass', className)}>
      <div className="relative overflow-x-auto scrollbar-none mask-fade-x" style={{ scrollbarGutter: 'stable' }}>
        <div className="relative" style={{ width: W }}>
          {/* Temperature trend SVG */}
          <svg
            aria-hidden
            viewBox={`0 0 ${W} ${H + 16}`}
            width={W}
            height={H + 16}
            className="absolute inset-x-0 top-10 pointer-events-none"
          >
            <defs>
              <linearGradient id="hourly-fill" x1="0" x2="0" y1="0" y2="1">
                <stop offset="0%" stopColor="hsl(var(--weather-accent))" stopOpacity="0.35" />
                <stop offset="100%" stopColor="hsl(var(--weather-accent))" stopOpacity="0" />
              </linearGradient>
            </defs>
            <path
              d={`${path} L ${W},${H} L 0,${H} Z`}
              fill="url(#hourly-fill)"
            />
            <path
              d={path}
              fill="none"
              stroke="hsl(var(--weather-accent))"
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeLinejoin="round"
              className="drop-shadow-[0_0_6px_hsl(var(--weather-glow)/0.6)]"
            />
          </svg>

          {/* Day-boundary dividers — sit above the SVG layer so they cross
              the temperature trend but stay below the hour cells. */}
          {dayBoundaries.map((b) => (
            <div
              key={`day-${b.index}`}
              className="pointer-events-none absolute top-0 bottom-0 flex flex-col items-start"
              style={{ left: `${b.index * 64}px` }}
              aria-hidden
            >
              <div className="h-full w-px bg-gradient-to-b from-transparent via-white/10 to-transparent" />
              <span className="absolute -top-1 left-1 rounded-pill bg-surface-3/60 px-1.5 py-0.5 text-[9px] uppercase tracking-wider text-muted-fg backdrop-blur-glass-subtle">
                {b.label}
              </span>
            </div>
          ))}

          {/* Hour columns */}
          <div className="relative flex">
            {hours.map((h, i) => {
              const date = new Date(h.time);
              const label =
                i === 0 ? nowLabel
                  : new Intl.DateTimeFormat(locale, { hour: 'numeric' }).format(date);
              const showRain = h.precipitationProbability != null && h.precipitationProbability > 10;
              const heavyGust = h.windGust != null && h.windGust >= 40;
              // Compact rain chip text: "55%" or "55% · 2mm" when the volume
              // is meaningful enough to call out vs. just a probability.
              const rainText = (() => {
                const p = h.precipitationProbability != null ? `${Math.round(h.precipitationProbability)}%` : '';
                const mm = h.precipitationMm != null && h.precipitationMm >= 0.2
                  ? ` · ${h.precipitationMm.toFixed(1)}mm`
                  : '';
                return `${p}${mm}`;
              })();
              return (
                <div
                  key={h.time}
                  className="relative flex w-16 flex-col items-center px-1 pt-3 pb-4 text-center"
                >
                  <div className={cn(
                    'text-[11px] uppercase tracking-wider',
                    i === 0 ? 'text-weather font-semibold' : 'text-muted-fg',
                  )}>
                    {label}
                  </div>
                  <WeatherIcon code={h.condition} className="my-1 h-5 w-5 text-fg/80" strokeWidth={1.5} />
                  <div className="text-fluid-sm font-semibold tabular-nums text-fg">
                    {fmtTemp(h.temperature, units, locale)}
                  </div>
                  {showRain && (
                    <div className="mt-1 inline-flex items-center gap-0.5 text-[10px] tabular-nums text-info">
                      <Droplets className="h-2.5 w-2.5" aria-hidden />
                      {rainText}
                    </div>
                  )}
                  {heavyGust && (
                    <div className="mt-0.5 inline-flex items-center gap-0.5 text-[10px] tabular-nums text-warning">
                      <Wind className="h-2.5 w-2.5" aria-hidden />
                      {Math.round(h.windGust ?? 0)}
                    </div>
                  )}
                  {/* Humidity micro-bar — anchors a sense of muggy vs. dry
                      hours without taking layout space. */}
                  {h.humidity != null && (
                    <div className="absolute inset-x-2 bottom-1 h-px overflow-hidden rounded-pill bg-white/4">
                      <div
                        className="h-full bg-info/60"
                        style={{ width: `${Math.max(0, Math.min(100, h.humidity))}%` }}
                        aria-label={`Humidity ${Math.round(h.humidity)}%`}
                      />
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
