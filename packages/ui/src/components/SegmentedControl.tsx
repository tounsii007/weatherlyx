'use client';

import { useReducedMotion } from 'framer-motion';
import { useId, useState, type KeyboardEvent, type ReactNode } from 'react';

import { cn } from '../cn';
import { MotionSpan } from '../motion';

/** Tight settle for the "magic ink" active indicator. */
const springSnappy = { type: 'spring', stiffness: 420, damping: 30 } as const;

export interface SegmentedOption<T extends string> {
  value: T;
  label: ReactNode;
  /** Optional icon shown before the label */
  icon?: ReactNode;
}

export interface SegmentedControlProps<T extends string> {
  options: SegmentedOption<T>[];
  value: T;
  onChange: (next: T) => void;
  ariaLabel: string;
  className?: string;
  size?: 'sm' | 'md';
}

/**
 * SegmentedControl — animated single-select tab strip.
 *
 * Uses Framer Motion's `layoutId` to slide the active indicator between
 * options, giving the iOS-style "magic ink" feel.  Keyboard navigation follows
 * APG: ArrowLeft / ArrowRight cycle through options, Home / End jump to ends.
 */
export function SegmentedControl<T extends string>({
  options,
  value,
  onChange,
  ariaLabel,
  className,
  size = 'md',
}: SegmentedControlProps<T>) {
  const groupId = useId();
  const reduce = useReducedMotion() ?? false;
  const [focusIndex, setFocusIndex] = useState(() =>
    Math.max(0, options.findIndex((o) => o.value === value)),
  );

  function handleKey(e: KeyboardEvent<HTMLDivElement>) {
    const last = options.length - 1;
    let next = focusIndex;
    if (e.key === 'ArrowRight') next = focusIndex >= last ? 0 : focusIndex + 1;
    else if (e.key === 'ArrowLeft') next = focusIndex <= 0 ? last : focusIndex - 1;
    else if (e.key === 'Home') next = 0;
    else if (e.key === 'End') next = last;
    else return;
    e.preventDefault();
    setFocusIndex(next);
    const opt = options[next];
    if (opt) onChange(opt.value);
  }

  const sizeCls = size === 'sm' ? 'h-9 text-xs' : 'h-11 text-sm';

  return (
    <div
      role="tablist"
      aria-label={ariaLabel}
      onKeyDown={handleKey}
      className={cn(
        'relative inline-flex items-center rounded-pill border border-white/10 bg-surface-1/60 p-1 backdrop-blur-glass',
        sizeCls,
        className,
      )}
    >
      {options.map((opt, i) => {
        const active = opt.value === value;
        return (
          <button
            key={opt.value}
            role="tab"
            type="button"
            aria-selected={active}
            tabIndex={active ? 0 : -1}
            onFocus={() => setFocusIndex(i)}
            onClick={() => onChange(opt.value)}
            className={cn(
              'relative z-10 inline-flex items-center justify-center gap-1.5 rounded-pill px-3 font-medium transition-colors duration-swift ease-standard',
              size === 'sm' ? 'h-7 px-2.5' : 'h-9 px-4',
              active ? 'text-fg' : 'text-fg/55 hover:text-fg/80',
            )}
          >
            {opt.icon}
            {opt.label}
            {active && (
              <MotionSpan
                layoutId={`seg-${groupId}`}
                transition={reduce ? { duration: 0 } : springSnappy}
                className="absolute inset-0 -z-10 rounded-pill bg-surface-3/85 shadow-inner-glow ring-1 ring-inset ring-white/10"
              />
            )}
          </button>
        );
      })}
    </div>
  );
}
