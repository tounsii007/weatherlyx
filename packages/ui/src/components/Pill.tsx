'use client';

import { cva, type VariantProps } from 'class-variance-authority';
import { forwardRef, type HTMLAttributes } from 'react';

import { cn } from '../cn';

/**
 * Pill — compact label / badge for tags, statuses, and metadata.
 *
 * Tones map to semantic colours; `weather` tone picks up the runtime accent.
 */
const pill = cva(
  [
    'relative isolate inline-flex items-center gap-1.5 overflow-hidden',
    'rounded-pill font-medium tabular-nums',
    'border backdrop-blur-glass-subtle',
    'transition-[color,background-color,border-color,box-shadow] duration-swift ease-standard',
    // subtle top-light inner sheen for a crisp glassy edge
    'before:pointer-events-none before:absolute before:inset-0 before:-z-10 before:rounded-pill',
    'before:bg-gradient-to-b before:from-white/10 before:to-transparent before:opacity-60',
  ],
  {
    variants: {
      tone: {
        neutral: 'bg-white/5 text-fg/80 border-white/10',
        primary: 'bg-primary/15 text-primary border-primary/30',
        weather: 'bg-weather/15 text-weather border-weather/30',
        success: 'bg-success/15 text-success border-success/30',
        warning: 'bg-warning/15 text-warning border-warning/30',
        danger:  'bg-danger/15 text-danger border-danger/30',
        info:    'bg-info/15 text-info border-info/30',
      },
      size: {
        sm: 'h-6 px-2 text-xs',
        md: 'h-7 px-3 text-sm',
        lg: 'h-9 px-4 text-base',
      },
    },
    defaultVariants: { tone: 'neutral', size: 'md' },
  },
);

export interface PillProps
  extends HTMLAttributes<HTMLSpanElement>,
    VariantProps<typeof pill> {}

export const Pill = forwardRef<HTMLSpanElement, PillProps>(function Pill(
  { className, tone, size, ...rest },
  ref,
) {
  return <span ref={ref} className={cn(pill({ tone, size }), className)} {...rest} />;
});
