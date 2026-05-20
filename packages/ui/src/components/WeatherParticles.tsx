'use client';

import type { WeatherConditionCode } from '@weatherlyx/shared';
import { useEffect, useRef } from 'react';

import { cn } from '../cn';

export interface WeatherParticlesProps {
  condition: WeatherConditionCode;
  className?: string;
}

/**
 * WeatherParticles — Canvas-based particle field driven by the current
 * weather condition.  Drawing on a `<canvas>` instead of mounting one motion
 * span per particle keeps frame cost flat (a single render call per frame
 * regardless of particle count).
 *
 * Particle profiles
 * -----------------
 *   rain / heavy-rain / drizzle  — vertical streaks, slight angle, glow
 *   snow / heavy-snow            — soft white dots with horizontal drift
 *   sleet / hail                 — short angled lines
 *   thunderstorm / thunderstorm-rain — rain + occasional lightning flash
 *   fog / haze / dust            — slow horizontal wisps
 *   anything else                — no overlay (gradient only)
 *
 * The canvas honours `prefers-reduced-motion`: when set, particles are
 * frozen in place at their initial positions rather than animated, so the
 * scene still has texture without movement.
 */
export function WeatherParticles({ condition, className }: WeatherParticlesProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(2, window.devicePixelRatio || 1);
    let width = canvas.clientWidth;
    let height = canvas.clientHeight;

    function resize() {
      if (!canvas) return;
      width = canvas.clientWidth;
      height = canvas.clientHeight;
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      ctx?.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
    resize();

    const ro = new ResizeObserver(resize);
    ro.observe(canvas);

    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const initialProfile = profileFor(condition);
    if (!initialProfile) {
      ctx.clearRect(0, 0, width, height);
      return () => ro.disconnect();
    }
    // After the null-check, narrow into a non-null binding so closures below
    // don't need their own null assertion (and so the rule lint stays happy).
    const profile: Profile = initialProfile;

    // Seed particles.  We over-provision then trim to avoid `new Array(n)`
    // grow-and-fill jitter on the first paint.
    const N = profile.density(width, height);
    const ps: Particle[] = Array.from({ length: N }, () => spawn(profile, width, height));

    // Lightning state: occasional flash for thunderstorm conditions.
    let lightningT = 0;
    let nextLightningAt = profile.lightning ? rand(4_000, 9_000) : Infinity;

    let raf = 0;
    let last = performance.now();
    function tick(now: number) {
      if (!ctx) return;
      const dt = Math.min(40, now - last);
      last = now;

      ctx.clearRect(0, 0, width, height);

      // Render particles.
      for (const p of ps) {
        if (!reduced) {
          p.x += p.vx * (dt / 16);
          p.y += p.vy * (dt / 16);
          if (p.wobble) p.x += Math.sin((now + p.seed) / 600) * 0.4;
          // Wrap-around for fog/haze; respawn-from-top for rain/snow.
          if (p.kind === 'fog') {
            if (p.x > width + 80) p.x = -80;
          } else if (p.y > height + 12) {
            Object.assign(p, spawn(profile, width, height));
            p.y = -12;
          }
        }
        drawParticle(ctx, p);
      }

      // Lightning flash.
      if (profile.lightning) {
        lightningT -= dt;
        if (lightningT <= 0 && now > nextLightningAt) {
          lightningT = 120; // ms
          nextLightningAt = now + rand(5_000, 12_000);
        }
        if (lightningT > 0) {
          const a = Math.max(0, lightningT / 120) * 0.35;
          ctx.fillStyle = `rgba(255,255,255,${a})`;
          ctx.fillRect(0, 0, width, height);
        }
      }

      raf = requestAnimationFrame(tick);
    }

    if (!reduced) {
      raf = requestAnimationFrame(tick);
    } else {
      // Render a single frame so reduced-motion users still see texture.
      ctx.clearRect(0, 0, width, height);
      for (const p of ps) drawParticle(ctx, p);
    }

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
    };
  }, [condition]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden
      className={cn('pointer-events-none absolute inset-0 h-full w-full', className)}
    />
  );
}

// ----------------------------------------------------------------------------
// Internal — particle types + drawing
// ----------------------------------------------------------------------------

type ParticleKind = 'rain' | 'snow' | 'sleet' | 'fog';

interface Particle {
  kind: ParticleKind;
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  alpha: number;
  wobble: boolean;
  seed: number;
}

interface Profile {
  kind: ParticleKind;
  density: (w: number, h: number) => number;
  lightning?: boolean;
}

function profileFor(c: WeatherConditionCode): Profile | null {
  switch (c) {
    case 'drizzle':
      return { kind: 'rain', density: (w, h) => Math.round(w * h / 18_000) };
    case 'rain':
      return { kind: 'rain', density: (w, h) => Math.round(w * h / 9_500) };
    case 'heavy-rain':
      return { kind: 'rain', density: (w, h) => Math.round(w * h / 6_500) };
    case 'thunderstorm-rain':
      return { kind: 'rain', density: (w, h) => Math.round(w * h / 7_000), lightning: true };
    case 'thunderstorm':
      return { kind: 'rain', density: (w, h) => Math.round(w * h / 12_000), lightning: true };
    case 'snow':
      return { kind: 'snow', density: (w, h) => Math.round(w * h / 11_000) };
    case 'heavy-snow':
      return { kind: 'snow', density: (w, h) => Math.round(w * h / 7_500) };
    case 'sleet':
    case 'hail':
      return { kind: 'sleet', density: (w, h) => Math.round(w * h / 10_500) };
    case 'fog':
    case 'haze':
    case 'dust':
      return { kind: 'fog', density: (w, h) => Math.round(w * h / 60_000) };
    default:
      return null;
  }
}

function spawn(p: Profile, w: number, h: number): Particle {
  const kind = p.kind;
  if (kind === 'rain') {
    return {
      kind,
      x: Math.random() * w,
      y: -Math.random() * h * 0.5,
      vx: 0.6 + Math.random() * 0.4,
      vy: 7 + Math.random() * 5,
      size: 8 + Math.random() * 8,
      alpha: 0.35 + Math.random() * 0.35,
      wobble: false,
      seed: Math.random() * 1000,
    };
  }
  if (kind === 'snow') {
    return {
      kind,
      x: Math.random() * w,
      y: -Math.random() * h * 0.5,
      vx: -0.2 + Math.random() * 0.4,
      vy: 0.6 + Math.random() * 1.2,
      size: 1.4 + Math.random() * 2.4,
      alpha: 0.5 + Math.random() * 0.4,
      wobble: true,
      seed: Math.random() * 1000,
    };
  }
  if (kind === 'sleet') {
    return {
      kind,
      x: Math.random() * w,
      y: -Math.random() * h * 0.5,
      vx: 0.4 + Math.random() * 0.5,
      vy: 4 + Math.random() * 3,
      size: 4 + Math.random() * 3,
      alpha: 0.45 + Math.random() * 0.3,
      wobble: false,
      seed: Math.random() * 1000,
    };
  }
  // fog
  return {
    kind,
    x: -50 + Math.random() * (w + 100),
    y: Math.random() * h,
    vx: 0.15 + Math.random() * 0.3,
    vy: 0,
    size: 80 + Math.random() * 140,
    alpha: 0.05 + Math.random() * 0.08,
    wobble: false,
    seed: Math.random() * 1000,
  };
}

function drawParticle(ctx: CanvasRenderingContext2D, p: Particle) {
  if (p.kind === 'rain') {
    ctx.strokeStyle = `rgba(180,210,255,${p.alpha})`;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(p.x, p.y);
    ctx.lineTo(p.x + p.vx * 1.4, p.y + p.size);
    ctx.stroke();
    return;
  }
  if (p.kind === 'snow') {
    ctx.fillStyle = `rgba(255,255,255,${p.alpha})`;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
    ctx.fill();
    return;
  }
  if (p.kind === 'sleet') {
    ctx.strokeStyle = `rgba(230,238,250,${p.alpha})`;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(p.x, p.y);
    ctx.lineTo(p.x + p.vx * 2, p.y + p.size);
    ctx.stroke();
    return;
  }
  // fog: soft radial gradient blob
  const g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, p.size);
  g.addColorStop(0, `rgba(255,255,255,${p.alpha})`);
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
  ctx.fill();
}

function rand(min: number, max: number) {
  return min + Math.random() * (max - min);
}
