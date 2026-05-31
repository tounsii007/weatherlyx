'use client';

import {
  fmtTemp,
  type CurrentWeather as Current,
  type Units,
} from '@weatherlyx/shared';
import { motion, useMotionValue, useReducedMotion, useSpring, useTransform, type MotionProps } from 'framer-motion';
import { MapPin } from 'lucide-react';
import type { ComponentType, ReactNode } from 'react';

import { cn } from '../cn';
import { MotionDiv } from '../motion';

import { TempDisplay } from './TempDisplay';
import { WeatherIcon } from './WeatherIcon';

/** Aurora Deep soft spring — governs the hero icon's pointer parallax lag. */
const springSoft = { type: 'spring', stiffness: 320, damping: 26, mass: 0.7 } as const;

/**
 * Locally-typed motion.div for the parallax wrapper. The shared `MotionDiv`
 * intersects `HTMLAttributes` (whose `style` is `CSSProperties`) with
 * `MotionProps`, which rejects `MotionValue` for `style.x/y` under
 * `exactOptionalPropertyTypes`. Typing `style` via `MotionProps` alone lets the
 * spring-driven `x`/`y` through. Same `as unknown as` retype pattern used in
 * CurrentWeather/AnimatedBackground for framer-motion 11 + React 19.
 */
const MotionFx = motion.div as unknown as ComponentType<
  MotionProps & { className?: string; children?: ReactNode }
>;

export interface HeroWeatherProps {
  current: Current;
  placeName: string;
  /** Sub-label, e.g. "Berlin, Germany · 14:32" — kept generic so caller formats it */
  subtitle?: string;
  /** Translated condition phrase, e.g. "Partly cloudy" */
  conditionLabel: string;
  units: Units;
  locale: string;
  feelsLikeLabel: string;
  /** Pre-formatted day high/low (e.g. "24°"), surfaced in the compact summary
   *  line beside feels-like. Optional + additive: when omitted the summary line
   *  simply shows feels-like, so existing call-sites are unaffected. Explicit
   *  `undefined` allowed under exactOptionalPropertyTypes. */
  highLabel?: string | undefined;
  lowLabel?: string | undefined;
  className?: string;
}

/**
 * HeroWeather — the giant headline card on the home + city pages.
 *
 * Layout
 * ------
 * Wide screens (sm+): two columns — left = place + temp + feels-like; right =
 *   floating icon with a soft weather-glow halo.
 * Phones: stacked, icon shrinks and centers above the temperature.
 *
 * Visual depth comes from three layered effects:
 *   1. Radial weather-tinted gradient at the top
 *   2. Glass card shell (already provided by .glass)
 *   3. Subtle film grain overlay (.grain)
 */
export function HeroWeather({
  current,
  placeName,
  subtitle,
  conditionLabel,
  units,
  locale,
  feelsLikeLabel,
  highLabel,
  lowLabel,
  className,
}: HeroWeatherProps) {
  const reduce = useReducedMotion() ?? false;
  const temp = Number(fmtTemp(current.temperature, units, locale).replace(/[^\d-]/g, ''));
  const feels = Number(fmtTemp(current.feelsLike, units, locale).replace(/[^\d-]/g, ''));
  const unitSuffix = fmtTemp(current.temperature, units, locale).replace(/[\d-]/g, '').trim();

  // Pointer parallax: the giant glyph tracks the cursor with a soft spring lag
  // for a sense of depth. Entirely disabled under reduced-motion (no listeners,
  // no transform) — the static float/halo carry the visual on their own.
  const px = useMotionValue(0);
  const py = useMotionValue(0);
  const iconX = useSpring(useTransform(px, [-0.5, 0.5], [-6, 6]), springSoft);
  const iconY = useSpring(useTransform(py, [-0.5, 0.5], [-5, 5]), springSoft);

  // Conditional spreads keep optional props absent (not `undefined`) when
  // reduced — required under `exactOptionalPropertyTypes`.
  const parallaxProps = reduce
    ? {}
    : {
        onPointerMove: (e: React.PointerEvent<HTMLDivElement>) => {
          const r = e.currentTarget.getBoundingClientRect();
          px.set((e.clientX - r.left) / r.width - 0.5);
          py.set((e.clientY - r.top) / r.height - 0.5);
        },
      };
  const iconStyle = reduce ? {} : { style: { x: iconX, y: iconY } };

  return (
    <MotionDiv
      initial={reduce ? false : { opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
      {...parallaxProps}
      className={cn(
        'relative overflow-hidden rounded-3xl glass grain',
        'p-6 sm:p-8',
        className,
      )}
    >
      {/* Weather-tinted radial halo */}
      <div
        aria-hidden
        className="pointer-events-none absolute -right-24 -top-24 h-72 w-72 rounded-full bg-weather-glow opacity-40 blur-3xl animate-pulse-glow"
      />
      <div
        aria-hidden
        className="pointer-events-none absolute -bottom-32 -left-16 h-72 w-72 rounded-full bg-weather opacity-15 blur-3xl"
      />
      {/* Interior weather glow — a broad, soft radial seated behind the headline
          temperature so the number reads as lit from within. Token-driven
          (hsl(var(--weather-glow))), tuned low so it adds depth without haze and
          stays correct in both themes. */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 [background:radial-gradient(60%_75%_at_22%_42%,hsl(var(--weather-glow)/0.16),transparent_70%)]"
      />
      {/* Gradient-accent top rim — a luminous weather-tinted hairline that
          catches light along the hero's upper edge (token-driven, no hex). */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-weather/50 to-transparent"
      />

      <div className="relative grid grid-cols-1 sm:grid-cols-[1fr_auto] items-end gap-6">
        <div className="min-w-0">
          <div className="inline-flex items-center gap-1.5 rounded-pill border border-white/10 bg-white/5 px-3 py-1 text-fluid-xs text-fg/80 backdrop-blur-glass-subtle">
            <MapPin className="h-3.5 w-3.5" aria-hidden />
            <span className="truncate">{placeName}</span>
          </div>
          {subtitle && (
            <div className="mt-2 text-fluid-sm text-muted-fg">{subtitle}</div>
          )}

          <div className="mt-5">
            <TempDisplay
              value={temp}
              unit={unitSuffix || '°'}
              size="hero"
            />
          </div>

          {/* Compact summary line — a single confident row carrying the day's
              high/low (when supplied) and the feels-like reading. Folds the
              feels-like out of TempDisplay so it isn't shown twice, and keeps
              the headline number dominant. */}
          <div className="mt-3 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-fluid-sm text-muted-fg">
            {highLabel && lowLabel && (
              <span className="font-medium tabular-nums text-fg/90">
                <span className="text-fg/55">H:</span>{highLabel}
                <span className="ml-2 text-fg/55">L:</span>{lowLabel}
              </span>
            )}
            {highLabel && lowLabel && (
              <span aria-hidden className="text-fg/30">·</span>
            )}
            <span className="tabular-nums">
              {feelsLikeLabel} <span className="font-medium text-fg/90">{feels}{unitSuffix || '°'}</span>
            </span>
          </div>

          <div className="mt-5 inline-flex items-center gap-2 rounded-pill bg-weather/15 px-3 py-1.5 text-fluid-sm font-medium text-weather">
            <span className="h-1.5 w-1.5 rounded-full bg-weather animate-pulse" />
            {conditionLabel}
          </div>
        </div>

        {/* Big weather icon with halo */}
        <div className="relative grid place-items-center pb-2 sm:pb-0">
          <div className="absolute inset-0 rounded-full bg-weather/20 blur-2xl animate-float" />
          <MotionFx
            {...iconStyle}
            className="relative will-change-transform"
          >
            <WeatherIcon
              code={current.condition}
              className="h-32 w-32 sm:h-40 sm:w-40 text-weather drop-shadow-[0_0_24px_hsl(var(--weather-glow)/0.5)]"
              strokeWidth={1.25}
            />
          </MotionFx>
        </div>
      </div>
    </MotionDiv>
  );
}
