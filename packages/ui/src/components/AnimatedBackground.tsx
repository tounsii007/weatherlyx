'use client';

import { conditionToGradient, type WeatherConditionCode } from '@weatherlyx/shared';

import { cn } from '../cn';

import { WeatherParticles } from './WeatherParticles';

export interface AnimatedBackgroundProps {
  condition: WeatherConditionCode;
  className?: string;
  /** When true, the canvas particle overlay is suppressed.  Use for cards
   *  that want only the gradient + halo (e.g. inside a small Compare tile). */
  noParticles?: boolean;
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
/**
 * CSS-variable based animated weather backdrop.
 *
 * Why not Tailwind classes (`from-${color}`) here?
 *   The JIT compiler can't see runtime-interpolated class names. The previous
 *   implementation built className strings from the condition map and silently
 *   shipped no styles in production. We use inline CSS variables instead so the
 *   gradient is always exactly what the condition map says.
 *
 * The particle overlay (rain, snow, sleet, fog wisps, thunderstorm flashes)
 * lives in a separate <canvas> rendered by `WeatherParticles`.  Canvas is
 * cheaper than 60+ React elements with their own RAF subscriptions and
 * scales linearly with viewport area instead of element count.
 */
export function AnimatedBackground({ condition, className, noParticles }: AnimatedBackgroundProps) {
  const [from, to] = conditionToGradient[condition];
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
      {!noParticles && <WeatherParticles condition={condition} />}
    </div>
  );
}

/** Accept '210 50% 60%' (HSL components) or '#abc' / '#aabbcc'. */
function formatColorToken(t: string): string {
  if (t.startsWith('#')) return t;
  if (/^\d/.test(t)) return `hsl(${t})`;
  return 'hsl(215 16% 25%)';
}
