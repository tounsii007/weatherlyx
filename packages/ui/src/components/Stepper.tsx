'use client';

import { cn } from '../cn';
import { MotionDiv } from '../motion';

export interface StepperProps {
  /** Total number of steps */
  count: number;
  /** Current step index (0-based) */
  current: number;
  /** Optional aria-label override */
  ariaLabel?: string;
  className?: string;
}

/**
 * Stepper — visual indicator for multi-step flows (onboarding, wizards).
 *
 * Renders one pill per step that fills from left as the user advances.
 * The active pill grows wider with a weather-tinted fill; completed pills
 * stay narrow but tinted, upcoming pills are muted.  Pure cosmetic — the
 * underlying form state is the source of truth.
 */
export function Stepper({ count, current, ariaLabel = 'Progress', className }: StepperProps) {
  return (
    <ol
      aria-label={ariaLabel}
      className={cn('flex items-center justify-center gap-2', className)}
    >
      {Array.from({ length: count }).map((_, i) => {
        const isPast = i < current;
        const isCurrent = i === current;
        return (
          <li
            key={i}
            aria-current={isCurrent ? 'step' : undefined}
            className="relative h-1.5 overflow-hidden rounded-full bg-white/8"
            style={{ width: isCurrent ? 32 : 16 }}
          >
            <MotionDiv
              initial={false}
              animate={{
                width: isPast || isCurrent ? '100%' : '0%',
                opacity: isCurrent ? 1 : isPast ? 0.55 : 0,
              }}
              transition={{ type: 'spring', stiffness: 280, damping: 30 } as const}
              className="absolute inset-y-0 left-0 rounded-full bg-weather shadow-glow-sm"
            />
          </li>
        );
      })}
    </ol>
  );
}
