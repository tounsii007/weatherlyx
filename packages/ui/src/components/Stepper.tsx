'use client';

import { useReducedMotion } from 'framer-motion';

import { cn } from '../cn';
import { MotionDiv, MotionLi } from '../motion';

/** Shared spring (Aurora Deep motion language — mirrors the iteration-1 cards'
 *  `springSoft`). Used for both the pill-width morph and the fill grow. */
const springSoft = { type: 'spring', stiffness: 320, damping: 26, mass: 0.7 } as const;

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
 * The active pill springs wider with a weather-tinted fill and a slow sheen
 * sweep that signals "in progress"; completed pills stay narrow but tinted,
 * upcoming pills are muted.  Pure cosmetic — the underlying form state is the
 * source of truth.
 *
 * Honours prefers-reduced-motion: the width morph still snaps via the spring
 * (it's a layout cue, not decoration) but the looping sheen is dropped.
 */
export function Stepper({ count, current, ariaLabel = 'Progress', className }: StepperProps) {
  const reduce = useReducedMotion() ?? false;

  return (
    <ol
      aria-label={ariaLabel}
      className={cn('flex items-center justify-center gap-2', className)}
    >
      {Array.from({ length: count }).map((_, i) => {
        const isPast = i < current;
        const isCurrent = i === current;
        return (
          <MotionLi
            key={i}
            aria-current={isCurrent ? 'step' : undefined}
            className="relative h-1.5 overflow-hidden rounded-full bg-white/8"
            initial={false}
            animate={{ width: isCurrent ? 32 : 16 }}
            transition={reduce ? { duration: 0.2, ease: [0.22, 1, 0.36, 1] } : springSoft}
          >
            <MotionDiv
              initial={false}
              animate={{
                width: isPast || isCurrent ? '100%' : '0%',
                opacity: isCurrent ? 1 : isPast ? 0.55 : 0,
              }}
              transition={reduce ? { duration: 0.25, ease: [0.22, 1, 0.36, 1] } : { ...springSoft, stiffness: 280, damping: 30 }}
              className="absolute inset-y-0 left-0 rounded-full bg-weather shadow-glow-sm"
            >
              {/* Sheen sweep on the active pill — a slow travelling highlight
                  that reads as live progress. Static (no loop) when reduced. */}
              {isCurrent && !reduce && (
                <MotionDiv
                  aria-hidden
                  className="absolute inset-y-0 w-1/2 rounded-full bg-gradient-to-r from-transparent via-white/55 to-transparent"
                  initial={{ x: '-120%' }}
                  animate={{ x: '320%' }}
                  transition={{ duration: 1.8, ease: 'easeInOut', repeat: Infinity, repeatDelay: 0.6 }}
                />
              )}
            </MotionDiv>
          </MotionLi>
        );
      })}
    </ol>
  );
}
