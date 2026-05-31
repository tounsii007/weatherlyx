'use client';

import { fmtTemp, type HourlyPoint, type Units } from '@weatherlyx/shared';
import { useReducedMotion } from 'framer-motion';
import { Droplets, Wind } from 'lucide-react';

import { cn } from '../cn';
import { MotionCircle, MotionPath } from '../motion';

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
  const reduce = useReducedMotion() ?? false;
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

  // Monotone-cubic spline through the points — a Fritsch–Carlson style tangent
  // clamp keeps the curve from overshooting between samples, so it stays smooth
  // (no kinks at data points) AND never invents a peak/dip the data doesn't have.
  const path = monotonePath(points);

  // "Now" sits at the first sample; we ride a glowing dot there so the present
  // moment is unmistakable on the trend line.
  const nowPoint = points[0];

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
                <stop offset="0%" stopColor="hsl(var(--weather-accent))" stopOpacity="0.38" />
                <stop offset="55%" stopColor="hsl(var(--weather-accent))" stopOpacity="0.12" />
                <stop offset="100%" stopColor="hsl(var(--weather-accent))" stopOpacity="0" />
              </linearGradient>
              {/* Horizontal accent→glow→accent sweep gives the trend line a
                  subtle luminous shimmer rather than a flat single tone. */}
              <linearGradient id="hourly-stroke" x1="0" x2="1" y1="0" y2="0">
                <stop offset="0%" stopColor="hsl(var(--weather-accent))" />
                <stop offset="50%" stopColor="hsl(var(--weather-glow))" />
                <stop offset="100%" stopColor="hsl(var(--weather-accent))" />
              </linearGradient>
            </defs>
            <path
              d={`${path} L ${W},${H} L 0,${H} Z`}
              fill="url(#hourly-fill)"
            />
            <MotionPath
              d={path}
              fill="none"
              stroke="url(#hourly-stroke)"
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeLinejoin="round"
              className="drop-shadow-[0_0_6px_hsl(var(--weather-glow)/0.6)]"
              initial={reduce ? false : { pathLength: 0, opacity: 0 }}
              animate={{ pathLength: 1, opacity: 1 }}
              transition={reduce ? { duration: 0 } : { pathLength: { duration: 0.9, ease: [0.22, 1, 0.36, 1] }, opacity: { duration: 0.3 } }}
            />
            {/* "Now" marker — a glowing accent dot anchored to the first sample.
                A faint outer halo + a bright core read as a live pin on the line. */}
            {nowPoint && (
              <>
                <MotionCircle
                  cx={nowPoint.x}
                  cy={nowPoint.y}
                  r="6"
                  fill="hsl(var(--weather-glow) / 0.25)"
                  initial={reduce ? false : { scale: 0, opacity: 0 }}
                  animate={reduce ? { opacity: 1 } : { scale: [1, 1.5, 1], opacity: 1 }}
                  transition={reduce
                    ? { duration: 0 }
                    : { scale: { duration: 2.4, repeat: Infinity, ease: 'easeInOut' }, opacity: { duration: 0.3, delay: 0.85 } }}
                  style={{ transformOrigin: `${nowPoint.x}px ${nowPoint.y}px` }}
                />
                <MotionCircle
                  cx={nowPoint.x}
                  cy={nowPoint.y}
                  r="3"
                  fill="hsl(var(--weather-accent))"
                  className="drop-shadow-[0_0_6px_hsl(var(--weather-glow)/0.9)]"
                  initial={reduce ? false : { scale: 0, opacity: 0 }}
                  animate={{ scale: 1, opacity: 1 }}
                  transition={reduce ? { duration: 0 } : { type: 'spring', stiffness: 340, damping: 22, delay: 0.85 }}
                  style={{ transformOrigin: `${nowPoint.x}px ${nowPoint.y}px` }}
                />
              </>
            )}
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
                        className="h-full bg-info/60 transition-[width] duration-lush ease-decelerate"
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

/**
 * Build a smooth SVG path through `pts` using monotone cubic interpolation
 * (Fritsch–Carlson tangents). Unlike a naive cardinal/Catmull-Rom spline this
 * never overshoots between samples, so the temperature line stays curvy and
 * kink-free without inventing peaks or dips the data doesn't contain.
 */
function monotonePath(pts: ReadonlyArray<{ x: number; y: number }>): string {
  const n = pts.length;
  if (n === 0) return '';
  const first = pts[0];
  if (!first) return '';
  if (n === 1) return `M ${first.x},${first.y}`;
  if (n === 2) {
    const b = pts[1];
    return b ? `M ${first.x},${first.y} L ${b.x},${b.y}` : `M ${first.x},${first.y}`;
  }

  // Secant slopes between consecutive points.
  const dx: number[] = [];
  const slope: number[] = [];
  for (let i = 0; i < n - 1; i++) {
    const a = pts[i];
    const b = pts[i + 1];
    if (!a || !b) continue;
    const h = b.x - a.x || 1;
    dx[i] = h;
    slope[i] = (b.y - a.y) / h;
  }

  // Endpoint + interior tangents, clamped to keep monotonicity.
  const m: number[] = new Array(n).fill(0);
  m[0] = slope[0] ?? 0;
  m[n - 1] = slope[n - 2] ?? 0;
  for (let i = 1; i < n - 1; i++) {
    const s0 = slope[i - 1];
    const s1 = slope[i];
    if (s0 === undefined || s1 === undefined) continue;
    if (s0 * s1 <= 0) {
      m[i] = 0; // local extremum → flat tangent, no overshoot
    } else {
      m[i] = (s0 + s1) / 2;
      const lim = 3 * Math.min(Math.abs(s0), Math.abs(s1));
      if (Math.abs(m[i] ?? 0) > lim) m[i] = Math.sign(m[i] ?? 0) * lim;
    }
  }

  let d = `M ${first.x},${first.y}`;
  for (let i = 0; i < n - 1; i++) {
    const a = pts[i];
    const b = pts[i + 1];
    const h = dx[i];
    const ma = m[i];
    const mb = m[i + 1];
    if (!a || !b || h === undefined || ma === undefined || mb === undefined) continue;
    // Hermite → cubic Bézier control points (thirds of the secant).
    const c1x = a.x + h / 3;
    const c1y = a.y + (ma * h) / 3;
    const c2x = b.x - h / 3;
    const c2y = b.y - (mb * h) / 3;
    d += ` C ${c1x},${c1y} ${c2x},${c2y} ${b.x},${b.y}`;
  }
  return d;
}
