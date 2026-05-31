'use client';

import { cn } from '../cn';

export interface SpinnerProps {
  size?: number;
  className?: string;
  label?: string;
}

/**
 * Spinner — accessible loading indicator.  Uses two concentric arcs so the
 * motion is visible on dark + light backgrounds without relying on contrast
 * alone.  Pair with `aria-busy` on the parent or pass a `label`.
 */
export function Spinner({ size = 20, className, label }: SpinnerProps) {
  return (
    <span
      role={label ? 'status' : undefined}
      aria-label={label}
      className={cn('inline-flex items-center justify-center', className)}
    >
      <svg
        width={size}
        height={size}
        viewBox="0 0 24 24"
        className="text-weather"
        aria-hidden={!label}
      >
        <circle
          cx="12" cy="12" r="9"
          stroke="currentColor" strokeOpacity="0.15"
          strokeWidth="2" fill="none"
        />
        <path
          d="M21 12a9 9 0 0 0-9-9"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          fill="none"
          className="origin-center animate-spin [filter:drop-shadow(0_0_3px_currentColor)]"
          style={{ animationDuration: '900ms' }}
        />
      </svg>
      {label && <span className="sr-only">{label}</span>}
    </span>
  );
}
