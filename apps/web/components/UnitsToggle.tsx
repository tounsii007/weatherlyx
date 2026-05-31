'use client';

import { MotionSpan } from '@weatherlyx/ui';
import { AnimatePresence, motion, useReducedMotion, type MotionProps } from 'framer-motion';
import { useTranslations } from 'next-intl';
import type { ButtonHTMLAttributes, ComponentType } from 'react';

import { useUi } from '@/lib/store';

/** Soft press spring — matches the iteration-1 card tap feedback. */
const pressSpring = { type: 'spring', stiffness: 320, damping: 26, mass: 0.7 } as const;

/**
 * Locally-typed motion.button. The shared `MotionButton` is typed via
 * `HTMLAttributes` (not `ButtonHTMLAttributes`), which drops `type`/`disabled`;
 * retyping with `ButtonHTMLAttributes & MotionProps` lets `type="button"` and
 * the press springs coexist. Same `as unknown as` retype the package uses for
 * framer-motion 11 + React 19 (see HeroWeather's MotionFx).
 */
const MotionButton = motion.button as unknown as ComponentType<
  ButtonHTMLAttributes<HTMLButtonElement> & MotionProps
>;

/**
 * UnitsToggle — one-tap °C ↔ °F switcher.
 *
 * Lives in the nav header next to the search trigger.  Switching temperature
 * also switches wind / precip / pressure / distance to the matching metric or
 * imperial defaults so the user gets a consistent set rather than half-and-half.
 *
 * Kept intentionally tiny — the full units panel still lives in Settings for
 * users who want °C with km/h while keeping inches for precipitation.
 *
 * Motion: the button springs on press/hover and the label flips vertically when
 * the unit changes, so the switch feels tactile rather than instantaneous.
 * Both collapse to a static state under prefers-reduced-motion.
 */
export function UnitsToggle() {
  const t = useTranslations();
  const unit = useUi((s) => s.units.temperature);
  const setUnits = useUi((s) => s.setUnits);
  const reduce = useReducedMotion() ?? false;

  function toggle() {
    if (unit === 'c') {
      setUnits({
        temperature: 'f', wind: 'mph', precipitation: 'in', pressure: 'inhg', distance: 'mi',
      });
    } else {
      setUnits({
        temperature: 'c', wind: 'kmh', precipitation: 'mm', pressure: 'hpa', distance: 'km',
      });
    }
  }

  const label = unit === 'c' ? '°C' : '°F';
  const next  = unit === 'c' ? '°F' : '°C';
  const aria = t.has('settings.units.title')
    ? `${t('settings.units.title')}: ${label} (${t.has('common.switch') ? t('common.switch' as never) : 'switch'} ${next})`
    : `Units: ${label} (switch to ${next})`;

  // Press/hover feedback — kept absent (not `undefined`) when reduced, as
  // required under exactOptionalPropertyTypes.
  const motionProps = reduce
    ? {}
    : {
        whileHover: { scale: 1.04, transition: pressSpring },
        whileTap: { scale: 0.92, transition: pressSpring },
      };

  return (
    <MotionButton
      type="button"
      onClick={toggle}
      aria-label={aria}
      title={aria}
      {...motionProps}
      className={[
        'relative inline-flex h-9 min-w-[3rem] items-center justify-center overflow-hidden rounded-pill',
        'border border-white/10 bg-surface-2/60 px-3 text-fluid-xs font-semibold',
        'text-fg/80 backdrop-blur-glass',
        'transition-colors duration-swift ease-standard',
        'hover:border-white/20 hover:bg-surface-3/70 hover:text-fg',
      ].join(' ')}
    >
      {reduce ? (
        <span className="tabular-nums">{label}</span>
      ) : (
        <AnimatePresence mode="popLayout" initial={false}>
          <MotionSpan
            key={label}
            initial={{ y: '110%', opacity: 0 }}
            animate={{ y: '0%', opacity: 1 }}
            exit={{ y: '-110%', opacity: 0 }}
            transition={pressSpring}
            className="tabular-nums"
          >
            {label}
          </MotionSpan>
        </AnimatePresence>
      )}
    </MotionButton>
  );
}
