'use client';

import { cva, type VariantProps } from 'class-variance-authority';
import { forwardRef, type HTMLAttributes } from 'react';

import { cn } from '../cn';

/**
 * Surface — a content container with elevation tiers.
 *
 * Use `Surface` for any boxed region that needs depth (sections, inline tiles,
 * input fields).  Use `GlassCard` instead when the container should float over
 * an animated background.
 *
 * Tiers
 * -----
 *   - `flat`  — no background, just rounding (transparent group of stats)
 *   - `1`     — subtle surface, used for input bgs and inline tiles
 *   - `2`     — standard card surface (most cards default here)
 *   - `3`     — popover / hover state
 *   - `4`     — modal / sheet
 */
const surface = cva(
  ['relative transition-colors duration-swift ease-standard'],
  {
    variants: {
      tier: {
        flat: '',
        '1': 'bg-surface-1/60 border border-white/5',
        '2': 'bg-surface-2/70 border border-white/10',
        '3': 'bg-surface-3/80 border border-white/12 shadow-glass',
        '4': 'bg-surface-4/85 border border-white/12 shadow-glass-lg',
      },
      radius: {
        none: 'rounded-none',
        sm: 'rounded-sm',
        md: 'rounded-md',
        lg: 'rounded-lg',
        xl: 'rounded-xl',
        '2xl': 'rounded-2xl',
      },
      interactive: {
        true: 'cursor-pointer hover:bg-surface-3/75 hover:border-white/20 hover:shadow-glass',
        false: '',
      },
      /**
       * Weather-reactive edge-light. Opt-in (default off, so every existing
       * Surface renders unchanged). When on, a token-driven inset ring tints the
       * card's rim with the live weather accent for ambient depth — subtle, and
       * correct in both themes since it composes `--weather-accent` with alpha.
       */
      glow: {
        true: 'shadow-[inset_0_0_0_1px_hsl(var(--weather-accent)/0.12),inset_0_1px_0_0_hsl(0_0%_100%/0.08),0_18px_40px_-24px_hsl(var(--weather-glow)/0.35)]',
        false: '',
      },
    },
    defaultVariants: { tier: '2', radius: 'lg', interactive: false, glow: false },
  },
);

export interface SurfaceProps
  extends HTMLAttributes<HTMLDivElement>,
    VariantProps<typeof surface> {}

export const Surface = forwardRef<HTMLDivElement, SurfaceProps>(function Surface(
  { className, tier, radius, interactive, glow, ...rest },
  ref,
) {
  return (
    <div
      ref={ref}
      className={cn(surface({ tier, radius, interactive, glow }), className)}
      {...rest}
    />
  );
});
