'use client';

import { cva, type VariantProps } from 'class-variance-authority';
import { useReducedMotion } from 'framer-motion';
import { Loader2 } from 'lucide-react';
import { forwardRef, useState, type ButtonHTMLAttributes, type ReactNode } from 'react';

import { cn } from '../cn';
import { MotionSpan } from '../motion';

/**
 * Button — the primary interactive primitive.
 *
 * Variants
 * --------
 *   - `primary`   — solid, weather-tinted call-to-action
 *   - `secondary` — translucent surface, used for inline actions
 *   - `ghost`     — text-only, hover-tinted, used in toolbars / menus
 *   - `danger`    — destructive (delete favourite, revoke push)
 *   - `weather`   — adopts the current weather palette (--weather-accent)
 *
 * All variants share:
 *   - Active scale-down feedback (`active:scale-[0.97]`)
 *   - Focus-visible ring via global `:focus-visible` rule
 *   - Loading state (icon spinner, button remains the same width)
 *   - `aria-busy` when `loading` so screen readers announce the state
 */
const button = cva(
  [
    'group/btn relative inline-flex items-center justify-center gap-2',
    'font-medium select-none whitespace-nowrap',
    'rounded-pill outline-none isolate overflow-hidden',
    'transition-all duration-swift ease-standard',
    'active:scale-[0.97]',
    'disabled:opacity-50 disabled:pointer-events-none',
  ],
  {
    variants: {
      variant: {
        primary: [
          'bg-primary text-primary-fg',
          // subtle top-light gradient sheen for glassy depth at rest
          'before:pointer-events-none before:absolute before:inset-0 before:rounded-pill',
          'before:bg-gradient-to-b before:from-white/20 before:to-transparent before:opacity-70',
          'shadow-glow-sm hover:shadow-glow',
          'hover:brightness-110',
        ],
        secondary: [
          'bg-surface-2/80 text-fg border border-white/10',
          'hover:bg-surface-3/80 hover:border-white/20',
          'backdrop-blur-glass',
        ],
        ghost: [
          'text-fg/80 hover:text-fg',
          'hover:bg-white/5',
        ],
        danger: [
          'bg-danger text-white',
          'hover:brightness-110 shadow-[0_0_24px_-4px_hsl(var(--danger)/0.6)]',
        ],
        weather: [
          'bg-weather text-primary-fg',
          // subtle top-light gradient sheen for glassy depth at rest
          'before:pointer-events-none before:absolute before:inset-0 before:rounded-pill',
          'before:bg-gradient-to-b before:from-white/20 before:to-transparent before:opacity-70',
          'shadow-glow hover:shadow-[0_0_40px_-4px_hsl(var(--weather-glow)/0.7)]',
          'hover:brightness-110',
        ],
      },
      size: {
        sm: 'h-8 px-3 text-sm',
        md: 'h-10 px-4 text-sm',
        lg: 'h-12 px-6 text-base',
        xl: 'h-14 px-8 text-lg',
        icon: 'h-10 w-10 px-0',
      },
      fullWidth: {
        true: 'w-full',
      },
    },
    defaultVariants: { variant: 'secondary', size: 'md' },
  },
);

export interface ButtonProps
  extends ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof button> {
  loading?: boolean;
  leftIcon?: ReactNode;
  rightIcon?: ReactNode;
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { className, variant, size, fullWidth, loading, leftIcon, rightIcon, children, disabled, onMouseEnter, ...rest },
  ref,
) {
  const reduce = useReducedMotion() ?? false;
  const [sheenKey, setSheenKey] = useState(0);
  const sheened = variant === 'primary' || variant === 'weather';

  return (
    <button
      ref={ref}
      className={cn(button({ variant, size, fullWidth }), className)}
      aria-busy={loading || undefined}
      disabled={disabled || loading}
      onMouseEnter={(e) => {
        if (sheened && !reduce) setSheenKey((k) => k + 1);
        onMouseEnter?.(e);
      }}
      {...rest}
    >
      {/* luminous diagonal light-sweep on hover (primary / weather) */}
      {sheened && !reduce && sheenKey > 0 && (
        <MotionSpan
          key={sheenKey}
          aria-hidden
          className="pointer-events-none absolute inset-y-0 z-[1] w-1/3 -skew-x-12 bg-gradient-to-r from-transparent via-white/30 to-transparent"
          initial={{ left: '-40%', opacity: 0 }}
          animate={{ left: '130%', opacity: [0, 1, 0] }}
          transition={{ duration: 0.7, ease: [0.22, 1, 0.36, 1] }}
        />
      )}
      <span className="relative z-10 inline-flex items-center justify-center gap-2">
        {loading ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : leftIcon}
        {children}
        {!loading && rightIcon}
      </span>
    </button>
  );
});
