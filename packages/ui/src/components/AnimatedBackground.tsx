import { motion } from 'framer-motion';
import { conditionToGradient, type WeatherConditionCode } from '@weatherlyx/shared';

import { cn } from '../cn';

export interface AnimatedBackgroundProps {
  condition: WeatherConditionCode;
  className?: string;
}

/**
 * Lightweight CSS-only animated weather backdrop. Heavy effects (precipitation streaks)
 * are layered with framer-motion so we can pause them when the page is hidden.
 */
export function AnimatedBackground({ condition, className }: AnimatedBackgroundProps) {
  const [from, to] = conditionToGradient[condition];
  const isRain = condition === 'rain' || condition === 'heavy-rain' || condition === 'drizzle';
  const isSnow = condition === 'snow' || condition === 'heavy-snow';

  return (
    <div className={cn('absolute inset-0 -z-10 overflow-hidden', className)} aria-hidden>
      <div
        className="absolute inset-0 transition-[background] duration-700"
        style={{ background: `linear-gradient(160deg, var(--tw-gradient-from), var(--tw-gradient-to))` }}
      />
      <div className={`absolute inset-0 from-${from} to-${to} bg-gradient-to-br`} />
      {/* glow */}
      <div className="absolute -top-32 left-1/3 h-[36rem] w-[36rem] rounded-full bg-white/15 blur-3xl mix-blend-screen" />
      {isRain ? <Streaks count={60} char="|" /> : null}
      {isSnow ? <Streaks count={40} char="*" wobble /> : null}
    </div>
  );
}

function Streaks({ count, char, wobble = false }: { count: number; char: string; wobble?: boolean }) {
  return (
    <div className="absolute inset-0 select-none">
      {Array.from({ length: count }).map((_, i) => {
        const left = (i * 17) % 100;
        const delay = (i * 53) % 1200;
        const duration = 800 + ((i * 31) % 800);
        return (
          <motion.span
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
          </motion.span>
        );
      })}
    </div>
  );
}
