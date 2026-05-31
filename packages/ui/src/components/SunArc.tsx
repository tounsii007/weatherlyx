'use client';

import { useReducedMotion } from 'framer-motion';
import { useMemo } from 'react';

import { cn } from '../cn';
import { MotionCircle, MotionPath } from '../motion';

export interface SunArcProps {
  /** Local time when the sun rose (Date in the place's local TZ already applied) */
  sunrise: Date;
  /** Local time when the sun will set */
  sunset: Date;
  /** "Now" reference — defaults to current wall-clock.  Pass an explicit date for SSR. */
  now?: Date;
  /** Localised label for sunrise (e.g. "Aufgang") */
  sunriseLabel: string;
  /** Localised label for sunset */
  sunsetLabel: string;
  /** Pre-formatted sunrise time (e.g. "06:34") — caller owns locale + 12h/24h. */
  sunriseTime: string;
  sunsetTime: string;
  className?: string;
}

/**
 * SunArc — visualises the sun's position across the day as a half-circle
 * arc with a glowing dot riding the arc at the current `now` ratio.
 *
 * - Below the horizon (before sunrise or after sunset): the dot anchors at
 *   the corresponding end of the arc and the arc tint dims to muted-fg.
 * - Drawn as inline SVG so it respects currentColor + the live
 *   --weather-accent / --weather-glow CSS variables.
 */
export function SunArc({
  sunrise, sunset, now = new Date(),
  sunriseLabel, sunsetLabel,
  sunriseTime, sunsetTime,
  className,
}: SunArcProps) {
  const reduce = useReducedMotion() ?? false;
  const { progress, isDay } = useMemo(() => {
    const r = sunrise.getTime();
    const s = sunset.getTime();
    const t = now.getTime();
    if (t <= r) return { progress: 0, isDay: false };
    if (t >= s) return { progress: 1, isDay: false };
    return { progress: (t - r) / Math.max(1, s - r), isDay: true };
  }, [sunrise, sunset, now]);

  // SVG layout — viewBox 200×100, arc spans (10,90) → (190,90) with apex at (100,10).
  const w = 200;
  const h = 100;
  const r = 90;
  const cx = w / 2;
  const cy = h - 10;

  // Angle: 180° (left, sunrise) → 0° (right, sunset)
  const theta = Math.PI - progress * Math.PI;
  const sunX = cx + r * Math.cos(theta);
  const sunY = cy - r * Math.sin(theta);

  return (
    <div className={cn('relative w-full', className)}>
      <svg
        viewBox={`0 0 ${w} ${h}`}
        width="100%"
        height="auto"
        aria-hidden
        className="overflow-visible"
        preserveAspectRatio="xMidYMid meet"
      >
        <defs>
          <linearGradient id="sunarc-fill" x1="0" x2="0" y1="0" y2="1">
            <stop offset="0%"   stopColor="hsl(var(--weather-accent))" stopOpacity="0.18" />
            <stop offset="100%" stopColor="hsl(var(--weather-accent))" stopOpacity="0" />
          </linearGradient>
          {/* Luminous accent→glow sweep for the travelled portion. */}
          <linearGradient id="sunarc-stroke" x1="0" x2="1" y1="0" y2="0">
            <stop offset="0%"   stopColor="hsl(var(--weather-accent))" />
            <stop offset="100%" stopColor="hsl(var(--weather-glow))" />
          </linearGradient>
          {/* Horizon fades out toward the edges so it frames the arc softly
              instead of cutting straight across the card. */}
          <linearGradient id="sunarc-horizon" x1="0" x2="1" y1="0" y2="0">
            <stop offset="0%"   stopColor="hsl(var(--fg))" stopOpacity="0" />
            <stop offset="50%"  stopColor="hsl(var(--fg))" stopOpacity="0.22" />
            <stop offset="100%" stopColor="hsl(var(--fg))" stopOpacity="0" />
          </linearGradient>
        </defs>

        {/* Horizon line */}
        <line
          x1={10} x2={w - 10} y1={cy} y2={cy}
          stroke="url(#sunarc-horizon)"
          strokeWidth="1.2"
          strokeDasharray="2 3"
        />

        {/* Arc — full half-circle */}
        <path
          d={`M ${cx - r},${cy} A ${r},${r} 0 0 1 ${cx + r},${cy}`}
          fill="url(#sunarc-fill)"
          stroke={isDay ? 'hsl(var(--weather-accent))' : 'hsl(var(--muted-fg) / 0.4)'}
          strokeWidth="1.5"
          strokeLinecap="round"
          className="transition-[stroke] duration-flow"
        />

        {/* Travelled portion — solid stroke, drawn in from sunrise on mount */}
        {isDay && progress > 0 && (
          <MotionPath
            d={`M ${cx - r},${cy} A ${r},${r} 0 0 1 ${sunX},${sunY}`}
            fill="none"
            stroke="url(#sunarc-stroke)"
            strokeWidth="2"
            strokeLinecap="round"
            className="drop-shadow-[0_0_6px_hsl(var(--weather-glow)/0.5)]"
            initial={reduce ? false : { pathLength: 0 }}
            animate={{ pathLength: 1 }}
            transition={reduce ? { duration: 0 } : { duration: 0.9, ease: [0.22, 1, 0.36, 1] }}
          />
        )}

        {/* Daytime glow halo — a soft luminous disc that gently breathes behind
            the sun so the dot reads as a light source, not a flat circle. */}
        {isDay && (
          <MotionCircle
            cx={sunX}
            cy={sunY}
            r={12}
            fill="hsl(var(--weather-glow) / 0.22)"
            initial={reduce ? false : { scale: 0.85, opacity: 0 }}
            animate={reduce ? { opacity: 1 } : { scale: [0.9, 1.15, 0.9], opacity: 1 }}
            transition={reduce
              ? { duration: 0 }
              : { scale: { duration: 3.2, repeat: Infinity, ease: 'easeInOut' }, opacity: { duration: 0.4, delay: 0.7 } }}
            style={{ transformOrigin: `${sunX}px ${sunY}px` }}
          />
        )}

        {/* Sun dot — settles into place with a soft spring on mount */}
        <MotionCircle
          cx={sunX}
          cy={sunY}
          r={isDay ? 7 : 5}
          fill={isDay ? 'hsl(var(--weather-accent))' : 'hsl(var(--muted-fg))'}
          className={isDay ? 'drop-shadow-[0_0_12px_hsl(var(--weather-glow)/0.8)]' : ''}
          initial={reduce ? false : { scale: 0, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={reduce ? { duration: 0 } : { type: 'spring', stiffness: 320, damping: 24, delay: isDay ? 0.7 : 0 }}
          style={{ transformOrigin: `${sunX}px ${sunY}px` }}
        />
        {isDay && (
          <circle
            cx={sunX}
            cy={sunY}
            r={3}
            fill="hsl(var(--fg))"
            opacity="0.85"
          />
        )}
      </svg>

      <div className="mt-1 flex items-center justify-between text-fluid-xs">
        <div>
          <div className="text-[10px] uppercase tracking-[0.18em] text-muted-fg">{sunriseLabel}</div>
          <div className="tabular-nums text-fg/90">{sunriseTime}</div>
        </div>
        <div className="text-right">
          <div className="text-[10px] uppercase tracking-[0.18em] text-muted-fg">{sunsetLabel}</div>
          <div className="tabular-nums text-fg/90">{sunsetTime}</div>
        </div>
      </div>
    </div>
  );
}
