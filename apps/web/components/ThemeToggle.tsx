'use client';

import { cn, MotionSpan } from '@weatherlyx/ui';
import { motion, useReducedMotion, type MotionProps } from 'framer-motion';
import { Monitor, Moon, Sun } from 'lucide-react';
import { useTheme } from 'next-themes';
import { useEffect, useId, useState, type ButtonHTMLAttributes, type ComponentType } from 'react';

/** Tight settle for the "magic ink" active pill — matches SegmentedControl. */
const springSnappy = { type: 'spring', stiffness: 420, damping: 30 } as const;
/** Soft press spring — matches the iteration-1 card tap feedback. */
const pressSpring = { type: 'spring', stiffness: 320, damping: 26, mass: 0.7 } as const;

/**
 * Locally-typed motion.button. The shared `MotionButton` is typed via
 * `HTMLAttributes` (not `ButtonHTMLAttributes`), which drops `type`; retyping
 * with `ButtonHTMLAttributes & MotionProps` lets `type="button"` and the press
 * spring coexist. Same `as unknown as` retype the package uses for
 * framer-motion 11 + React 19 (see HeroWeather's MotionFx).
 */
const MotionButton = motion.button as unknown as ComponentType<
  ButtonHTMLAttributes<HTMLButtonElement> & MotionProps
>;

/**
 * ThemeToggle — 3-way light/dark/system control rendered as a compact
 * icon group in the NavBar.
 *
 * - Hidden until mounted to avoid the next-themes hydration warning.
 * - Active option pill picks up the weather palette (--weather-accent) and
 *   slides between options via a shared `layoutId` spring (iOS "magic ink").
 * - Each icon button springs on press for tactile feedback.
 * - Keyboard: ArrowLeft/ArrowRight cycle through options.
 */
export function ThemeToggle() {
  const { theme, setTheme } = useTheme();
  const reduce = useReducedMotion() ?? false;
  const groupId = useId();
  const [mounted, setMounted] = useState(false);
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { setMounted(true); }, []);

  if (!mounted) {
    // Reserve the slot size so the NavBar layout doesn't shift on hydration.
    return <div className="h-8 w-[6.5rem] rounded-pill bg-transparent" aria-hidden />;
  }

  const options: { value: 'light' | 'dark' | 'system'; icon: typeof Sun; label: string }[] = [
    { value: 'light', icon: Sun, label: 'Light' },
    { value: 'dark', icon: Moon, label: 'Dark' },
    { value: 'system', icon: Monitor, label: 'System' },
  ];

  // Press feedback spread — kept absent (not `undefined`) when reduced, as
  // required under exactOptionalPropertyTypes.
  const pressProps = reduce ? {} : { whileTap: { scale: 0.86, transition: pressSpring } };

  return (
    <div
      role="radiogroup"
      aria-label="Theme"
      className="inline-flex items-center gap-0.5 rounded-pill border border-white/10 bg-surface-1/60 p-0.5 backdrop-blur-glass-subtle"
    >
      {options.map((o) => {
        const active = (theme ?? 'system') === o.value;
        const Icon = o.icon;
        return (
          <MotionButton
            key={o.value}
            type="button"
            role="radio"
            aria-checked={active}
            aria-label={o.label}
            onClick={() => setTheme(o.value)}
            {...pressProps}
            className={cn(
              'relative grid h-7 w-7 place-items-center rounded-pill transition-colors duration-swift',
              active ? 'text-weather' : 'text-fg/55 hover:text-fg/90',
            )}
          >
            {active && (
              <MotionSpan
                layoutId={`theme-active-${groupId}`}
                transition={reduce ? { duration: 0 } : springSnappy}
                className="absolute inset-0 -z-10 rounded-pill bg-weather/15"
              />
            )}
            <Icon className="h-3.5 w-3.5" aria-hidden />
          </MotionButton>
        );
      })}
    </div>
  );
}
