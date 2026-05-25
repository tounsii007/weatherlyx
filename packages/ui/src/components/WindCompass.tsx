'use client';

import { cn } from '../cn';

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
 */
export function WindCompass({
  degrees,
  cardinal,
  speedLabel,
  size = DEFAULT_SIZE,
  className,
}: WindCompassProps) {
  const hasDir = degrees != null && Number.isFinite(degrees);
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
      <svg viewBox="0 0 100 100" width={size} height={size} aria-hidden>
        {/* Outer ring */}
        <circle
          cx="50" cy="50" r="46"
          fill="none"
          stroke="hsl(var(--fg) / 0.12)"
          strokeWidth="1"
          strokeDasharray="2 4"
        />
        {/* Cardinal tick labels */}
        <g fontSize="9" fontWeight="600" fill="hsl(var(--muted-fg))" textAnchor="middle">
          <text x="50" y="11">N</text>
          <text x="92" y="53">E</text>
          <text x="50" y="95">S</text>
          <text x="8"  y="53">W</text>
        </g>

        {/* Directional arrow — rotated around centre.  Drawn from south
            (tail) to north (head) so rotation=0 points north. */}
        {hasDir && (
          <g
            transform={`rotate(${rotation} 50 50)`}
            style={{ transition: 'transform 480ms cubic-bezier(0.22, 1, 0.36, 1)' }}
          >
            <defs>
              <linearGradient id="wc-arrow" x1="0" y1="100%" x2="0" y2="0%">
                <stop offset="0%"  stopColor="hsl(var(--weather))" stopOpacity="0.3" />
                <stop offset="100%" stopColor="hsl(var(--weather))" stopOpacity="1" />
              </linearGradient>
            </defs>
            <path
              d="M50 18 L57 38 L50 34 L43 38 Z"
              fill="url(#wc-arrow)"
              stroke="hsl(var(--weather))"
              strokeWidth="0.5"
              strokeLinejoin="round"
            />
            {/* Tail mark — small dot opposite the arrow */}
            <circle cx="50" cy="78" r="2" fill="hsl(var(--weather) / 0.6)" />
          </g>
        )}
      </svg>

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
