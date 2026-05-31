'use client';

import { useReducedMotion } from 'framer-motion';

import { cn } from '../cn';
import { MotionDiv } from '../motion';

export interface WindCompassProps {
  /** Wind direction in degrees (0 = N, 90 = E, 180 = S, 270 = W).
   *  By meteorological convention this is the direction the wind is COMING FROM. */
  degrees: number | null | undefined;
  /** Cardinal label like "NW" — shown in the centre.  We compute it from
   *  degrees if not provided, but the caller usually already has it. */
  cardinal?: string;
  /** Wind speed text, e.g. "12 km/h".  Rendered under the cardinal letter. */
  speedLabel?: string;
  /** Pixel size of the compass.  The SVG scales to fit. */
  size?: number;
  className?: string;
}

const DEFAULT_SIZE = 96;

/** Spring that eases the needle toward a new bearing (Aurora Deep motion
 *  language — soft and slightly under-damped so a direction change settles
 *  with a gentle overshoot instead of a flat linear sweep). */
const NEEDLE_SPRING = { type: 'spring', stiffness: 90, damping: 16, mass: 0.8 } as const;

/**
 * WindCompass — a small SVG widget that visualises wind direction.
 *
 * Layout:
 *   - Outer dotted ring with N / E / S / W tick labels
 *   - Inner arrow rotated to point FROM the wind source toward the centre
 *     (matches the meteorological convention: "wind from the NW")
 *   - Centre stack: cardinal letter on top, optional speed beneath
 *
 * Why an arrow rather than a needle: the arrow tail naturally reads as
 * "wind coming from over there," which is what people picture when they
 * say "NE wind."
 *
 * Motion: the arrow lives in its own overlay layer whose rotation is animated
 * by a framer-motion spring, so a changing bearing eases (with a hair of
 * overshoot) toward the new heading. When prefers-reduced-motion is set the
 * arrow snaps to the target angle with no transition.
 */
export function WindCompass({
  degrees,
  cardinal,
  speedLabel,
  size = DEFAULT_SIZE,
  className,
}: WindCompassProps) {
  const hasDir = degrees != null && Number.isFinite(degrees);
  const reduce = useReducedMotion() ?? false;
  // Meteorological "from" direction is what providers report.  We rotate the
  // arrow so the tail sits at that compass point and the head meets the
  // centre — visually: "wind is blowing out of this direction toward you."
  const rotation = hasDir ? (degrees as number) : 0;
  const label = cardinal ?? (hasDir ? degreesToCardinal(degrees as number) : '—');

  return (
    <div
      className={cn('relative inline-grid place-items-center select-none', className)}
      style={{ width: size, height: size }}
      aria-label={hasDir ? `Wind from ${label}` : 'Wind direction unknown'}
      role="img"
    >
      {/* Static base: ring + cardinal ticks. */}
      <svg viewBox="0 0 100 100" width={size} height={size} aria-hidden className="absolute inset-0">
        {/* Outer ring */}
        <circle
          cx="50" cy="50" r="46"
          fill="none"
          stroke="hsl(var(--fg) / 0.12)"
          strokeWidth="1"
          strokeDasharray="2 4"
        />
        {/* Inner ring — a continuous hairline that quiets the dotted outer ring
            and gives the dial a second concentric layer of depth. */}
        <circle cx="50" cy="50" r="38" fill="none" stroke="hsl(var(--fg) / 0.06)" strokeWidth="1" />
        {/* Centre hub glow — soft accent disc the needle pivots over. */}
        <circle cx="50" cy="50" r="14" fill="hsl(var(--weather-glow) / 0.14)" />
        {/* Cardinal tick labels */}
        <g fontSize="9" fontWeight="600" fill="hsl(var(--muted-fg))" textAnchor="middle">
          <text x="50" y="11">N</text>
          <text x="92" y="53">E</text>
          <text x="50" y="95">S</text>
          <text x="8"  y="53">W</text>
        </g>
      </svg>

      {/* Arrow overlay — its own layer so a single MotionDiv can spring-rotate
          the needle around the centre without touching the static base SVG.
          Drawn from south (tail) to north (head) so rotation=0 points north. */}
      {hasDir && (
        <MotionDiv
          aria-hidden
          className="absolute inset-0 will-change-transform"
          initial={false}
          animate={{ rotate: rotation }}
          transition={reduce ? { duration: 0 } : NEEDLE_SPRING}
        >
          <svg viewBox="0 0 100 100" width={size} height={size} className="overflow-visible">
            <defs>
              <linearGradient id="wc-arrow" x1="0" y1="100%" x2="0" y2="0%">
                <stop offset="0%"  stopColor="hsl(var(--weather))" stopOpacity="0.3" />
                <stop offset="100%" stopColor="hsl(var(--weather))" stopOpacity="1" />
              </linearGradient>
              {/* Accent sweep that fades around the source sector at the rim. */}
              <linearGradient id="wc-sector" x1="0" y1="0" x2="1" y2="0">
                <stop offset="0%"   stopColor="hsl(var(--weather-glow))" stopOpacity="0" />
                <stop offset="50%"  stopColor="hsl(var(--weather-glow))" stopOpacity="0.9" />
                <stop offset="100%" stopColor="hsl(var(--weather-glow))" stopOpacity="0" />
              </linearGradient>
            </defs>
            {/* Source-sector arc — a short luminous rim segment centred on the
                "from" bearing so the wind origin is unmistakable as it spins. */}
            <path
              d="M 38.1,7.6 A 46 46 0 0 1 61.9,7.6"
              fill="none"
              stroke="url(#wc-sector)"
              strokeWidth="2.5"
              strokeLinecap="round"
            />
            <path
              d="M50 18 L57 38 L50 34 L43 38 Z"
              fill="url(#wc-arrow)"
              stroke="hsl(var(--weather))"
              strokeWidth="0.5"
              strokeLinejoin="round"
              className="drop-shadow-[0_0_4px_hsl(var(--weather-glow)/0.7)]"
            />
            {/* Source dot at the rim — glowing pin on the "from" direction. */}
            <circle cx="50" cy="7.6" r="2.4" fill="hsl(var(--weather))" className="drop-shadow-[0_0_5px_hsl(var(--weather-glow)/0.9)]" />
            {/* Tail mark — small dot opposite the arrow */}
            <circle cx="50" cy="78" r="2" fill="hsl(var(--weather) / 0.6)" />
          </svg>
        </MotionDiv>
      )}

      {/* Centre stack — sits above the SVG so the cardinal stays readable
          even as the arrow spins. */}
      <div className="pointer-events-none absolute inset-0 grid place-items-center">
        <div className="text-center">
          <div className="font-display text-fluid-base font-semibold tabular-nums text-fg">
            {label}
          </div>
          {speedLabel && (
            <div className="text-[10px] tabular-nums text-muted-fg">{speedLabel}</div>
          )}
        </div>
      </div>
    </div>
  );
}

/** Subset of the shared helper so this component stays self-contained. */
function degreesToCardinal(deg: number): string {
  const dirs = ['N','NE','E','SE','S','SW','W','NW'];
  const i = Math.round(((deg % 360) / 45)) % 8;
  return dirs[i] ?? '—';
}
