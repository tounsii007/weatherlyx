'use client';

import { conditionToGradient, type WeatherConditionCode } from '@weatherlyx/shared';
import { motion, type MotionProps } from 'framer-motion';
import type { ComponentType, HTMLAttributes } from 'react';

import { cn } from '../cn';

// framer-motion 11 + React 19 widens its element generics to `unknown`, which
// drops className/style/etc. from the inferred prop shape. We retype the spread
// over standard HTML span attributes so authoring stays type-safe at the call
// site even though the runtime is the same `motion.span`.
const MotionSpan = motion.span as unknown as ComponentType<HTMLAttributes<HTMLSpanElement> & MotionProps>;

export interface AnimatedBackgroundProps {
  condition: WeatherConditionCode;
  className?: string;
}

/**
 * CSS-variable based animated weather backdrop.
 *
 * Why not Tailwind classes (`from-${color}`) here?
 *   The JIT compiler can't see runtime-interpolated class names. The previous
 *   implementation built className strings from the condition map and silently
 *   shipped no styles in production. We use inline CSS variables instead so the
 *   gradient is always exactly what the condition map says.
 */
export function AnimatedBackground({ condition, className }: AnimatedBackgroundProps) {
  const [from, to] = conditionToGradient[condition];
  const isRain = condition === 'rain' || condition === 'heavy-rain' || condition === 'drizzle';
  const isSnow = condition === 'snow' || condition === 'heavy-snow';

  const fromCss = formatColorToken(from);
  const toCss = formatColorToken(to);

  return (
    <div
      className={cn('absolute inset-0 -z-10 overflow-hidden', className)}
      style={{
        background: `linear-gradient(160deg, ${fromCss} 0%, ${toCss} 100%)`,
      }}
      aria-hidden
    >
      <div className="absolute -top-32 left-1/3 h-[36rem] w-[36rem] rounded-full bg-white/15 blur-3xl mix-blend-screen" />
      {isRain ? <Streaks count={60} char="|" /> : null}
      {isSnow ? <Streaks count={40} char="*" wobble /> : null}
    </div>
  );
}

/** Accept '210 50% 60%' (HSL components) or '#abc' / '#aabbcc'. */
function formatColorToken(t: string): string {
  if (t.startsWith('#')) return t;
  if (/^\d/.test(t)) return `hsl(${t})`;
  return 'hsl(215 16% 25%)';
}

function Streaks({ count, char, wobble = false }: { count: number; char: string; wobble?: boolean }) {
  return (
    <div className="absolute inset-0 select-none motion-reduce:hidden">
      {Array.from({ length: count }).map((_, i) => {
        const left = (i * 17) % 100;
        const delay = (i * 53) % 1200;
        const duration = 800 + ((i * 31) % 800);
        return (
          <MotionSpan
            key={i}
            className="absolute -top-4 text-white/30"
            style={{ left: `${left}%`, fontSize: 14 }}
            initial={{ y: '-10%', x: 0, opacity: 0 }}
            animate={{ y: '110%', x: wobble ? [-4, 4, -4] : 0, opacity: [0, 1, 1, 0] }}
            transition={{
              duration: duration / 1000,
              ease: 'linear',
              delay: delay / 1000,
              repeat: Infinity,
            }}
          >
            {char}
          </MotionSpan>
        );
      })}
    </div>
  );
}
