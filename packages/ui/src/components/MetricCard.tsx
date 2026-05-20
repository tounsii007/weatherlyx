'use client';

import { cn } from '../cn';
import { MotionDiv } from '../motion';

import { Surface } from './Surface';

export interface MetricCardProps {
  label: string;
  value: string;
  /** Optional sub-line (e.g. "from NW 12 km/h").  Explicit `undefined` allowed
   *  so call-sites can pass conditional expressions without spreading. */
  hint?: string | undefined;
  /** Lucide icon or any react node, rendered top-right inside a tinted circle */
  icon?: React.ReactNode | undefined;
  /** 0..1 — renders a progress arc / bar tied to a max (e.g. UV 0..11) */
  progress?: number | undefined;
  /** Tone for the icon ring + accent */
  tone?: 'neutral' | 'weather' | 'success' | 'warning' | 'danger' | 'info';
  /** Stagger delay (s) — for grid reveal */
  delay?: number;
  className?: string;
  /** When true, the card pulses softly to signal a live value (e.g. wind gust) */
  live?: boolean;
}

/**
 * MetricCard — small stat tile used inside the home + city detail bento grids.
 *
 * Encodes the visual language used across the app for "one number" displays:
 *   - tiny uppercase label on top
 *   - large tabular value
 *   - optional inline icon (top-right, tone-tinted circle)
 *   - optional progress bar at the bottom (e.g. UV index, humidity)
 *   - optional hint line for context (compass direction, units)
 */
export function MetricCard({
  label,
  value,
  hint,
  icon,
  progress,
  tone = 'neutral',
  delay = 0,
  className,
  live,
}: MetricCardProps) {
  const tonePill =
    tone === 'weather' ? 'bg-weather/15 text-weather'
      : tone === 'success' ? 'bg-success/15 text-success'
      : tone === 'warning' ? 'bg-warning/15 text-warning'
      : tone === 'danger'  ? 'bg-danger/15 text-danger'
      : tone === 'info'    ? 'bg-info/15 text-info'
      : 'bg-white/8 text-fg/80';

  const progressColor =
    tone === 'success' ? 'bg-success'
      : tone === 'warning' ? 'bg-warning'
      : tone === 'danger'  ? 'bg-danger'
      : tone === 'info'    ? 'bg-info'
      : 'bg-weather';

  return (
    <MotionDiv
      initial={{ opacity: 0, y: 12, scale: 0.96 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ duration: 0.42, delay, ease: [0.22, 1, 0.36, 1] }}
      className={cn('h-full', className)}
    >
      <Surface tier="2" radius="xl" className="group relative h-full overflow-hidden p-4">
        {live && (
          <span className="absolute right-3 top-3 h-2 w-2 animate-pulse rounded-full bg-success shadow-[0_0_8px_hsl(var(--success))]" />
        )}
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="text-[11px] font-medium uppercase tracking-[0.16em] text-muted-fg">
              {label}
            </div>
            <div className="mt-2 font-display text-fluid-xl tabular-nums tracking-tight-x leading-tight text-fg">
              {value}
            </div>
            {hint && <div className="mt-1 text-fluid-xs text-muted-fg">{hint}</div>}
          </div>
          {icon && (
            <div className={cn('grid h-9 w-9 place-items-center rounded-full', tonePill)}>
              {icon}
            </div>
          )}
        </div>

        {progress != null && (
          <div className="mt-4 h-1 overflow-hidden rounded-pill bg-white/6">
            <div
              className={cn('h-full rounded-pill transition-[width] duration-lush ease-decelerate', progressColor)}
              style={{ width: `${Math.max(0, Math.min(1, progress)) * 100}%` }}
            />
          </div>
        )}

        {/* Subtle gloss on hover */}
        <div className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-white/15 to-transparent opacity-0 transition-opacity duration-flow group-hover:opacity-100" />
      </Surface>
    </MotionDiv>
  );
}
