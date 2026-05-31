'use client';

import { conditionToGradient, type WeatherConditionCode } from '@weatherlyx/shared';
import { useReducedMotion } from 'framer-motion';
import { useMemo } from 'react';

import { cn } from '../cn';
import { MotionDiv } from '../motion';

import { WeatherParticles } from './WeatherParticles';

export interface AnimatedBackgroundProps {
  condition: WeatherConditionCode;
  className?: string;
  /** Suppress the precip/fog particle canvas (e.g. inside a small Compare tile). */
  noParticles?: boolean;
  /** Blazing-hot override — turns a clear sky into a harsh, glaring sun + heat haze. */
  hot?: boolean;
}

/**
 * AnimatedBackground — a living sky that reflects the actual weather.
 *
 * The backdrop is never just "dark or light": it is the sky for this moment.
 * A condition-driven gradient sets the base hue (deep azure for clear, slate for
 * rain, violet-black for storms, soft white-blue for snow), then animated scene
 * elements bring it to life:
 *   - a rotating sun with a glow halo (clear/partly-cloudy day) — blazing white
 *     and shimmering when it's hot;
 *   - a moon + twinkling starfield at night;
 *   - layered clouds drifting across at depth-dependent speeds;
 *   - rain / snow / sleet / fog particles (the WeatherParticles canvas).
 *
 * Everything honours `prefers-reduced-motion`: loops freeze to a static scene.
 */
export function AnimatedBackground({ condition, className, noParticles, hot }: AnimatedBackgroundProps) {
  const reduce = useReducedMotion() ?? false;
  const night = condition === 'clear-night' || condition === 'partly-cloudy-night';
  const sun = condition === 'clear-day' || condition === 'partly-cloudy-day';
  const harsh = sun && !!hot;
  const clouds = cloudSpec(condition);
  const [from, to] = harsh ? HOT_GRADIENT : conditionToGradient[condition];

  return (
    <div
      className={cn('absolute inset-0 -z-10 overflow-hidden', className)}
      style={{ background: `linear-gradient(160deg, ${css(from)} 0%, ${css(to)} 100%)` }}
      aria-hidden
    >
      {night && <Stars reduce={reduce} />}
      {night && <Moon />}
      {sun && <Sun harsh={harsh} reduce={reduce} />}
      {clouds && <Clouds spec={clouds} reduce={reduce} />}
      {harsh && <HeatHaze reduce={reduce} />}
      {!noParticles && <WeatherParticles condition={condition} />}

      {/* Soft horizon shadow grounds the scene. */}
      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-1/3 bg-gradient-to-t from-black/15 to-transparent" />
    </div>
  );
}

/** Harsh midday-heat sky: hazy warm blue washing into a glaring gold horizon. */
const HOT_GRADIENT: [string, string] = ['200 78% 60%', '44 96% 80%'];

function Sun({ harsh, reduce }: { harsh: boolean; reduce: boolean }) {
  const size = harsh ? 240 : 168;
  const rayColor = harsh ? 'rgba(255,255,255,0.6)' : 'rgba(255,240,190,0.42)';
  return (
    <div
      className="pointer-events-none absolute"
      style={{ top: '7%', right: '13%', width: size, height: size }}
    >
      {/* Pulsing glow halo */}
      <MotionDiv
        className="absolute inset-0 rounded-full"
        style={{
          background: harsh
            ? 'radial-gradient(circle, rgba(255,255,255,0.95) 0%, rgba(255,243,205,0.5) 42%, rgba(255,210,110,0) 72%)'
            : 'radial-gradient(circle, rgba(255,249,224,0.9) 0%, rgba(255,221,120,0.34) 46%, rgba(255,200,90,0) 72%)',
          filter: harsh ? 'blur(10px)' : 'blur(6px)',
        }}
        animate={reduce ? { scale: 1, opacity: 0.95 } : { scale: [1, 1.08, 1], opacity: [0.85, 1, 0.85] }}
        transition={{ duration: harsh ? 3 : 5, repeat: Infinity, ease: 'easeInOut' }}
      />
      {/* Rotating rays */}
      <MotionDiv
        className="absolute"
        style={{
          inset: '-28%',
          borderRadius: '9999px',
          background: `repeating-conic-gradient(from 0deg, ${rayColor} 0deg 1.6deg, transparent 1.6deg 15deg)`,
          maskImage: 'radial-gradient(closest-side, transparent 33%, #000 40%, #000 63%, transparent 72%)',
          WebkitMaskImage: 'radial-gradient(closest-side, transparent 33%, #000 40%, #000 63%, transparent 72%)',
        }}
        animate={reduce ? { rotate: 0 } : { rotate: 360 }}
        transition={{ duration: harsh ? 64 : 108, repeat: Infinity, ease: 'linear' }}
      />
      {/* Disc */}
      <div
        className="absolute rounded-full"
        style={{
          inset: '30%',
          background: harsh
            ? 'radial-gradient(circle, #ffffff 0%, #fff3d6 58%, #ffd86b 100%)'
            : 'radial-gradient(circle, #fffdf5 0%, #ffe9a8 64%, #ffd24a 100%)',
          boxShadow: harsh
            ? '0 0 90px 34px rgba(255,240,200,0.6)'
            : '0 0 54px 18px rgba(255,221,120,0.45)',
        }}
      />
    </div>
  );
}

function Moon() {
  return (
    <div
      className="pointer-events-none absolute"
      style={{ top: '9%', right: '15%', width: 128, height: 128 }}
    >
      <div
        className="absolute inset-0 rounded-full"
        style={{
          background: 'radial-gradient(circle, rgba(226,232,240,0.5) 0%, rgba(148,163,184,0) 70%)',
          filter: 'blur(10px)',
        }}
      />
      <div
        className="absolute rounded-full"
        style={{
          inset: '24%',
          background: 'radial-gradient(circle at 36% 34%, #f8fafc 0%, #cbd5e1 68%, #94a3b8 100%)',
          boxShadow: '0 0 34px 8px rgba(203,213,225,0.4)',
        }}
      />
    </div>
  );
}

function Stars({ reduce }: { reduce: boolean }) {
  const stars = useMemo(
    () =>
      Array.from({ length: 40 }, (_, i) => ({
        x: hash(i * 2 + 1) * 100,
        y: hash(i * 2 + 3) * 56,
        s: 1 + hash(i * 7) * 1.8,
        dur: 2 + hash(i * 5) * 3.5,
        delay: hash(i * 11) * 3,
      })),
    [],
  );
  return (
    <div className="pointer-events-none absolute inset-0">
      {stars.map((st, i) => (
        <MotionDiv
          key={i}
          className="absolute rounded-full bg-white"
          style={{ left: `${st.x}%`, top: `${st.y}%`, width: st.s, height: st.s }}
          animate={reduce ? { opacity: 0.7 } : { opacity: [0.15, 0.9, 0.15] }}
          transition={reduce ? { duration: 0 } : { duration: st.dur, repeat: Infinity, delay: st.delay, ease: 'easeInOut' }}
        />
      ))}
    </div>
  );
}

interface CloudSpec {
  count: number;
  tint: 'light' | 'grey' | 'dark';
  speed: number;
  opacity: number;
}

function cloudSpec(c: WeatherConditionCode): CloudSpec | null {
  switch (c) {
    case 'partly-cloudy-day':
    case 'partly-cloudy-night':
      return { count: 2, tint: 'light', speed: 95, opacity: 0.85 };
    case 'cloudy':
      return { count: 3, tint: 'light', speed: 82, opacity: 0.9 };
    case 'overcast':
      return { count: 4, tint: 'grey', speed: 74, opacity: 0.9 };
    case 'wind':
      return { count: 3, tint: 'grey', speed: 34, opacity: 0.8 };
    case 'drizzle':
    case 'rain':
      return { count: 3, tint: 'dark', speed: 56, opacity: 0.92 };
    case 'heavy-rain':
    case 'thunderstorm':
    case 'thunderstorm-rain':
    case 'hurricane':
    case 'tornado':
      return { count: 4, tint: 'dark', speed: 44, opacity: 0.95 };
    case 'snow':
    case 'heavy-snow':
    case 'sleet':
    case 'hail':
      return { count: 3, tint: 'grey', speed: 70, opacity: 0.85 };
    default:
      return null; // clear / fog / haze / dust — handled by gradient + particles
  }
}

function Clouds({ spec, reduce }: { spec: CloudSpec; reduce: boolean }) {
  const clouds = useMemo(
    () =>
      Array.from({ length: spec.count }, (_, i) => ({
        top: 3 + hash(i * 3 + 2) * 46,
        scale: 0.7 + hash(i * 5) * 0.85,
        dur: spec.speed * (0.8 + hash(i * 7) * 0.6),
        delay: -hash(i * 9) * spec.speed,
        op: spec.opacity * (0.7 + hash(i * 4) * 0.4),
      })),
    [spec],
  );
  return (
    <div className="pointer-events-none absolute inset-0">
      {clouds.map((cl, i) => (
        <MotionDiv
          key={i}
          className="absolute"
          style={{ top: `${cl.top}%`, opacity: cl.op }}
          initial={{ x: '-35vw' }}
          animate={reduce ? { x: '45vw' } : { x: ['-35vw', '135vw'] }}
          transition={reduce ? { duration: 0 } : { duration: cl.dur, repeat: Infinity, ease: 'linear', delay: cl.delay }}
        >
          <Cloud tint={spec.tint} scale={cl.scale} />
        </MotionDiv>
      ))}
    </div>
  );
}

function Cloud({ tint, scale }: { tint: CloudSpec['tint']; scale: number }) {
  const fill =
    tint === 'dark'
      ? 'rgba(71,85,105,0.6)'
      : tint === 'grey'
        ? 'rgba(203,213,225,0.8)'
        : 'rgba(255,255,255,0.88)';
  return (
    <div className="relative h-16 w-44" style={{ transform: `scale(${scale})`, filter: 'blur(7px)' }}>
      <div className="absolute bottom-0 left-0 h-10 w-44 rounded-full" style={{ background: fill }} />
      <div className="absolute bottom-3 left-7 h-16 w-24 rounded-full" style={{ background: fill }} />
      <div className="absolute bottom-2 left-24 h-12 w-20 rounded-full" style={{ background: fill }} />
    </div>
  );
}

function HeatHaze({ reduce }: { reduce: boolean }) {
  return (
    <MotionDiv
      className="pointer-events-none absolute inset-x-0 bottom-0 h-2/5"
      style={{ background: 'linear-gradient(to top, rgba(255,247,224,0.2), transparent)' }}
      animate={reduce ? { opacity: 0.65 } : { opacity: [0.45, 0.85, 0.45] }}
      transition={{ duration: 3.5, repeat: Infinity, ease: 'easeInOut' }}
    />
  );
}

/** Accept '210 50% 60%' (HSL components) or '#abc' / '#aabbcc'. */
function css(t: string): string {
  if (t.startsWith('#')) return t;
  if (/^\d/.test(t)) return `hsl(${t})`;
  return 'hsl(215 16% 25%)';
}

/** Deterministic [0,1) hash so star/cloud layouts are stable across SSR + renders. */
function hash(n: number): number {
  const f = Math.sin((n + 1) * 999.73) * 43758.5453;
  return f - Math.floor(f);
}
