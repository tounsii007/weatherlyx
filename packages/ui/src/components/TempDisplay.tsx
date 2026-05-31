'use client';

import { animate, useReducedMotion } from 'framer-motion';
import { useEffect, useState } from 'react';

import { cn } from '../cn';
import { MotionDiv, MotionSpan } from '../motion';

export interface TempDisplayProps {
  /** Already-rounded temperature value (e.g. 21) */
  value: number;
  /** Unit suffix — typically `°C` or `°F` */
  unit?: string;
  /** Size preset.  `hero` is for the home / city pages. */
  size?: 'sm' | 'md' | 'lg' | 'hero';
  /** Whether to render a feels-like row below the main number */
  feelsLike?: number;
  feelsLikeLabel?: string;
  className?: string;
}

/**
 * TempDisplay — the headline temperature number.
 *
 * The number reveals with a quick blur-in spring, the unit slides in beside it
 * a tick later (staggered for that "page-just-loaded" feel).  Uses tabular
 * numbers so multi-digit values don't jitter when they change.
 */
export function TempDisplay({
  value,
  unit = '°',
  size = 'lg',
  feelsLike,
  feelsLikeLabel = 'Feels like',
  className,
}: TempDisplayProps) {
  const reduce = useReducedMotion() ?? false;

  // Count-up: the hero number rolls into place on mount and whenever the value
  // changes (e.g. unit toggle). Reduced-motion users get the final value at
  // once. Rounding happens per-frame and width stays stable via tabular-nums.
  const [display, setDisplay] = useState(value);
  useEffect(() => {
    if (reduce) {
      setDisplay(value);
      return;
    }
    const controls = animate(display, value, {
      duration: 0.62,
      ease: [0.22, 1, 0.36, 1],
      onUpdate: (v) => setDisplay(Math.round(v)),
    });
    return () => controls.stop();
    // Intentionally keyed on `value`/`reduce` only — the tween reads the current
    // `display` as its start value once, then animates to the new `value`.
  }, [value, reduce]);

  const sizeCls =
    size === 'hero' ? 'text-fluid-hero font-display tracking-tight-xx'
      : size === 'lg' ? 'text-fluid-3xl font-display tracking-tight-x'
      : size === 'md' ? 'text-fluid-2xl font-display tracking-tight-x'
      : 'text-fluid-xl font-display';

  return (
    <div className={cn('flex flex-col items-baseline', className)}>
      <div className="flex items-start gap-1">
        <MotionSpan
          initial={reduce ? false : { opacity: 0, y: 8, filter: 'blur(6px)' }}
          animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
          transition={{ duration: 0.42, ease: [0.22, 1, 0.36, 1] }}
          className={cn(sizeCls, 'tabular-nums leading-none text-fg')}
        >
          {display}
        </MotionSpan>
        <MotionSpan
          initial={reduce ? false : { opacity: 0, y: 4 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4, delay: 0.08, ease: [0.22, 1, 0.36, 1] }}
          className={cn(
            'text-fg/60 leading-none',
            size === 'hero' ? 'text-fluid-2xl mt-2'
              : size === 'lg' ? 'text-fluid-xl mt-1.5'
              : size === 'md' ? 'text-fluid-lg mt-1'
              : 'text-base mt-0.5',
          )}
        >
          {unit}
        </MotionSpan>
      </div>
      {feelsLike !== undefined && (
        <MotionDiv
          initial={reduce ? false : { opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: 0.4, delay: 0.18 }}
          className="text-fluid-sm text-muted-fg mt-1 tabular-nums"
        >
          {feelsLikeLabel} {feelsLike}{unit}
        </MotionDiv>
      )}
    </div>
  );
}
