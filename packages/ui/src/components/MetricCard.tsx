'use client';

import { useReducedMotion } from 'framer-motion';

import { cn } from '../cn';
import { MotionDiv } from '../motion';

import { Surface } from './Surface';

/** Shared spring presets (Aurora Deep motion language). Inlined so the
 *  component stays self-contained; mirrors springSoft from the design spec. */
const springSoft = { type: 'spring', stiffness: 320, damping: 26, mass: 0.7 } as const;

export interface MetricCardProps {
  label: string;
  value: string;
  /** Optional sub-line (e.g. "from NW 12 km/h").  Explicit `undefined` allowed
   *  so call-sites can pass conditional expressions without spreading. */
  hint?: string | undefined;
  /** Small trailing element rendered on the value's baseline (e.g. a rotated
   *  wind-direction arrow, a "+2°" feels-like delta, or a peak-hour chip).
   *  Kept visually quiet so the headline `value` stays dominant. Any react
   *  node; explicit `undefined` allowed for conditional call-sites. */
  aside?: React.ReactNode | undefined;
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
  /** Promote this tile to a "featured" bento cell: a more confident value size,
   *  airier padding, and a soft weather-tinted radial wash for depth. Purely
   *  presentational — additive, so existing call-sites are unaffected. */
  featured?: boolean;
  /** Grid column span for the asymmetric bento. Applied to the outer grid item
   *  via responsive classes (1 on mobile, the requested span from `sm`). The
   *  parent grid stays the single source of truth for the column count. */
  colSpan?: 1 | 2;
  /** Grid row span for tiles that should stand taller (e.g. a tile carrying a
   *  small inline visual). Defaults to 1. */
  rowSpan?: 1 | 2;
  /** Optional inline visual (sparkline, compass, mini-bar) rendered below the
   *  value — typically only supplied on `featured` tiles. Explicit `undefined`
   *  allowed for conditional call-sites under exactOptionalPropertyTypes. */
  visual?: React.ReactNode | undefined;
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
 *
 * Sizing
 * ------
 * A tile can opt into a richer footprint for the asymmetric bento via three
 * additive props — `featured` (bigger value + tinted wash + room for a
 * `visual`), `colSpan`, and `rowSpan`. Defaults reproduce the original 1×1
 * tile exactly, so every existing call-site renders byte-for-byte the same.
 */
export function MetricCard({
  label,
  value,
  hint,
  aside,
  icon,
  progress,
  tone = 'neutral',
  delay = 0,
  className,
  live,
  featured = false,
  colSpan = 1,
  rowSpan = 1,
  visual,
}: MetricCardProps) {
  const reduce = useReducedMotion() ?? false;

  const tonePill =
    tone === 'weather' ? 'bg-weather/15 text-weather'
      : tone === 'success' ? 'bg-success/15 text-success'
      : tone === 'warning' ? 'bg-warning/15 text-warning'
      : tone === 'danger'  ? 'bg-danger/15 text-danger'
      : tone === 'info'    ? 'bg-info/15 text-info'
      : 'bg-white/8 text-fg/80';

  // `text-*` is paired with `bg-*` so the bar's leading-edge tip can pick up the
  // tone via `currentColor` (the tip uses bg-current + a currentColor glow).
  const progressColor =
    tone === 'success' ? 'bg-success text-success'
      : tone === 'warning' ? 'bg-warning text-warning'
      : tone === 'danger'  ? 'bg-danger text-danger'
      : tone === 'info'    ? 'bg-info text-info'
      : 'bg-weather text-weather';

  // Span classes are spelled out as full literals (no string interpolation) so
  // Tailwind's content scanner keeps them. A wide tile spans 2 columns at every
  // width: on the 2-col mobile bento that means full-bleed (roomy, never
  // crushed), and on the wider sm/lg grids it spans 2 of the denser tracks for
  // the asymmetric rhythm. Featured tiles default to wide when none is asked.
  const effectiveColSpan = colSpan === 2 || featured ? 2 : 1;
  const colSpanCls = effectiveColSpan === 2 ? 'col-span-2' : '';
  // Row span only engages from `sm` up — a taller cell needs a multi-row track
  // to grow into, which the single-column-ish mobile flow can't provide.
  const rowSpanCls = rowSpan === 2 ? 'sm:row-span-2' : '';

  // Featured value is one step larger + tighter for headline presence; the
  // standard tile keeps the original fluid-xl.
  const valueCls = featured
    ? 'font-display text-fluid-2xl tabular-nums tracking-tight-xx leading-[0.95] text-fg'
    : 'font-display text-fluid-xl tabular-nums tracking-tight-x leading-tight text-fg';

  // Spread hover/tap conditionally so the keys are absent (not `undefined`)
  // when reduced — required under `exactOptionalPropertyTypes`.
  const hoverProps = reduce
    ? {}
    : {
        whileHover: { y: -4, scale: featured ? 1.008 : 1.012, transition: springSoft },
        whileTap: { scale: 0.985, transition: springSoft },
      };

  return (
    <MotionDiv
      initial={reduce ? false : { opacity: 0, y: 12, scale: 0.96 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ duration: 0.42, delay, ease: [0.22, 1, 0.36, 1] }}
      {...hoverProps}
      className={cn('h-full will-change-transform', colSpanCls, rowSpanCls, className)}
    >
      <Surface
        tier="2"
        radius="xl"
        // Featured tiles opt into the weather-reactive edge-light (an ambient
        // inset ring + soft drop) for cleaner separation and hierarchy; standard
        // tiles keep the flat tier-2 surface.
        glow={featured}
        className={cn(
          'group relative flex h-full flex-col overflow-hidden',
          featured ? 'p-5' : 'p-4',
        )}
      >
        {/* Weather-tinted radial wash — only on featured tiles, for depth. Lives
            behind the content (token-driven, no hex, correct in both themes). */}
        {featured && (
          <div
            aria-hidden
            className="pointer-events-none absolute -right-16 -top-16 h-40 w-40 rounded-full bg-weather-glow/20 blur-3xl"
          />
        )}
        {/* Weather edge-light: a hairline ring that warms on hover, giving the
            card a sense of catching ambient light. Subtle in both themes. */}
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0 rounded-xl ring-1 ring-inset ring-weather/0 transition duration-flow group-hover:ring-weather/20"
        />
        {live && (
          <span className="absolute right-3 top-3 z-10 h-2 w-2 animate-pulse rounded-full bg-success shadow-[0_0_8px_hsl(var(--success))]" />
        )}
        <div className="relative flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="text-[11px] font-medium uppercase tracking-[0.16em] text-muted-fg">
              {label}
            </div>
            <div className="mt-2 flex items-baseline gap-1.5">
              <span className={valueCls}>
                {value}
              </span>
              {aside != null && (
                <span className="min-w-0 truncate text-fluid-xs font-medium tabular-nums text-muted-fg">
                  {aside}
                </span>
              )}
            </div>
            {hint && <div className="mt-1 text-fluid-xs text-muted-fg">{hint}</div>}
          </div>
          {icon && (
            <div
              className={cn(
                'grid shrink-0 place-items-center rounded-full',
                featured ? 'h-10 w-10' : 'h-9 w-9',
                tonePill,
              )}
            >
              {icon}
            </div>
          )}
        </div>

        {/* Optional inline visual (sparkline / compass / mini-bars). Pushed to
            sit just under the headline; grows to fill a taller featured cell. */}
        {visual != null && (
          <div className="relative mt-3 min-w-0 grow">{visual}</div>
        )}

        {progress != null && (
          // `mt-auto` anchors the bar to the card's lower edge so a tile that
          // gets stretched to a taller bento row still reads as deliberate
          // (bar at the bottom) rather than floating with empty space below.
          // The `pt-4`-equivalent gap is preserved by the auto margin, which is
          // always ≥ the prior fixed gap on a min-height card.
          <div className="relative mt-auto h-1 overflow-visible rounded-pill bg-white/6">
            <MotionDiv
              className={cn('relative h-full rounded-pill', progressColor)}
              initial={reduce ? false : { width: 0 }}
              animate={{ width: `${Math.max(0, Math.min(1, progress)) * 100}%` }}
              transition={reduce ? { duration: 0 } : { ...springSoft, stiffness: 180 }}
            >
              {/* Luminous leading edge — inherits the tone via currentColor */}
              <span
                aria-hidden
                className="absolute right-0 top-1/2 h-1.5 w-1.5 -translate-y-1/2 rounded-full bg-current opacity-80 shadow-[0_0_8px_currentColor]"
              />
            </MotionDiv>
          </div>
        )}

        {/* Subtle gloss on hover */}
        <div className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-white/15 to-transparent opacity-0 transition-opacity duration-flow group-hover:opacity-100" />
      </Surface>
    </MotionDiv>
  );
}
