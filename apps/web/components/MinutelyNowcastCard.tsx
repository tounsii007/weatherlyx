'use client';

import type { MinutelyPoint, Units } from '@weatherlyx/shared';
import { MotionDiv, Surface } from '@weatherlyx/ui';
import { useReducedMotion } from 'framer-motion';
import { CloudRain, Umbrella } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useMemo } from 'react';

interface MinutelyNowcastCardProps {
  minutely: MinutelyPoint[] | null | undefined;
  units: Units;
}

/** Soft settle spring shared across the Aurora Deep card group. */
const springSoft = { type: 'spring', stiffness: 320, damping: 26, mass: 0.7 } as const;

/** mm/h below which a step counts as dry. */
const WET = 0.1;
/** mm/h that maps to a full-height bar; lighter rain keeps a visible stub. */
const REF_INTENSITY = 8;

/**
 * MinutelyNowcastCard — the "rain starting in X min" hyperlocal nowcast.
 *
 * Reads the minute-scale precipitation series (1-min from OpenWeatherMap,
 * 15-min from Open-Meteo, normalized server-side to an mm/h rate) and renders
 * an animated intensity bar chart with a plain-language headline derived from
 * when rain starts or stops. Self-hides when the whole window is dry, so it
 * only appears when it has something useful to say — the Dark Sky behaviour.
 */
export function MinutelyNowcastCard({ minutely, units }: MinutelyNowcastCardProps) {
  const t = useTranslations();
  const reduce = useReducedMotion() ?? false;
  const pts = useMemo(() => (minutely ?? []).slice(0, 9), [minutely]);

  const spec = useMemo(() => deriveHeadline(pts), [pts]);
  if (pts.length < 2 || !spec) return null;

  // Resolve the localized title/subtitle from the headline descriptor. The
  // `{value}` placeholder carries the rounded minutes-to-change.
  const titleKey = `nowcast.${spec.kind}` as const;
  const subKey = `nowcast.${spec.kind}Sub` as const;
  const title = t(titleKey as never, { value: spec.minutes ?? 0 } as never);
  const subtitle = t(subKey as never);

  const peak = Math.max(...pts.map((p) => p.precipitationMm));

  return (
    <MotionDiv
      initial={reduce ? false : { opacity: 0, y: 12, scale: 0.97 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={reduce ? { duration: 0 } : { duration: 0.42, ease: [0.22, 1, 0.36, 1] }}
      {...(reduce ? {} : { whileHover: { y: -4, scale: 1.008, transition: springSoft } })}
      className="will-change-transform"
    >
    <Surface
      tier="2"
      radius="2xl"
      className="p-4 transition-shadow duration-flow ease-standard hover:shadow-glass sm:p-5"
    >
      <div className="flex items-center gap-2.5">
        <span
          className="grid h-8 w-8 shrink-0 place-items-center rounded-full"
          style={{ backgroundColor: `${spec.color}26`, color: spec.color }}
        >
          <spec.Icon className="h-4 w-4" aria-hidden />
        </span>
        <div className="min-w-0 flex-1">
          <div className="font-display text-fluid-base font-semibold leading-tight tracking-tight-x">
            {title}
          </div>
          {subtitle && (
            <div className="truncate text-fluid-xs text-muted-fg">{subtitle}</div>
          )}
        </div>
        <span className="shrink-0 text-fluid-xs tabular-nums text-muted-fg">
          {fmtRate(peak, units, t)}
        </span>
      </div>

      {/* Animated intensity bars */}
      <div className="mt-4 flex h-16 items-end gap-1" aria-hidden>
        {pts.map((p, i) => {
          const norm = Math.min(1, p.precipitationMm / REF_INTENSITY);
          const shaped = norm <= 0 ? 0.04 : 0.12 + 0.88 * Math.sqrt(norm);
          return (
            <MotionDiv
              key={p.time}
              className="flex-1 rounded-t-md"
              style={{
                background:
                  p.precipitationMm <= WET
                    ? 'rgba(255,255,255,0.07)'
                    : `linear-gradient(to top, ${barColor(p.precipitationMm)}, ${barColor(p.precipitationMm)}aa)`,
                transformOrigin: 'bottom',
              }}
              initial={{ scaleY: 0, opacity: 0.2 }}
              animate={{ scaleY: 1, opacity: 1, height: `${Math.round(shaped * 100)}%` }}
              transition={{ delay: 0.03 * i, duration: 0.5, ease: [0.05, 0.7, 0.1, 1] }}
            />
          );
        })}
      </div>

      {/* Axis labels — first / middle / last */}
      <div className="mt-1.5 flex justify-between text-[10px] tabular-nums text-muted-fg">
        <span>{t('nowcast.now')}</span>
        <span>{relLabel(pts[Math.floor(pts.length / 2)]!, pts[0]!, t)}</span>
        <span>{relLabel(pts[pts.length - 1]!, pts[0]!, t)}</span>
      </div>
    </Surface>
    </MotionDiv>
  );
}

type Translate = ReturnType<typeof useTranslations>;

/** i18n-resolvable headline descriptor — text is looked up in the component so
 *  this stays a pure, locale-agnostic data transform. `kind` maps to the
 *  `nowcast.<kind>` / `nowcast.<kind>Sub` message keys. */
interface HeadlineSpec {
  kind: 'rainStopping' | 'rainContinuing' | 'rainStarting';
  /** Rounded minutes-to-change for the `{value}` placeholder (omitted when N/A). */
  minutes?: number;
  Icon: typeof CloudRain;
  color: string;
}

function deriveHeadline(pts: MinutelyPoint[]): HeadlineSpec | null {
  if (pts.length < 2) return null;
  const anyWet = pts.some((p) => p.precipitationMm > WET);
  if (!anyWet) return null; // dry window → card hidden

  const minutesTo = (idx: number): number => {
    const diff = (new Date(pts[idx]!.time).getTime() - new Date(pts[0]!.time).getTime()) / 60000;
    return Math.round(diff / 5) * 5;
  };

  const wetNow = pts[0]!.precipitationMm > WET;
  if (wetNow) {
    const stopIdx = pts.findIndex((p) => p.precipitationMm <= WET);
    if (stopIdx > 0) {
      return { kind: 'rainStopping', minutes: minutesTo(stopIdx), Icon: Umbrella, color: '#38bdf8' };
    }
    return { kind: 'rainContinuing', Icon: CloudRain, color: '#38bdf8' };
  }

  const startIdx = pts.findIndex((p) => p.precipitationMm > WET);
  return { kind: 'rainStarting', minutes: minutesTo(startIdx), Icon: Umbrella, color: '#818cf8' };
}

function barColor(mmh: number): string {
  if (mmh >= 7.6) return '#7c3aed'; // heavy → violet
  if (mmh >= 2.5) return '#2563eb'; // moderate → blue
  return '#0ea5e9'; // light → sky
}

function relLabel(p: MinutelyPoint, first: MinutelyPoint, t: Translate): string {
  const m = Math.round((new Date(p.time).getTime() - new Date(first.time).getTime()) / 60000);
  if (m <= 0) return t('nowcast.now');
  if (m % 60 === 0) return `+${m / 60}h`;
  return `+${m}m`;
}

function fmtRate(mmh: number, units: Units, t: Translate): string {
  if (units.precipitation === 'in') {
    return t('nowcast.rateIn', { value: (mmh * 0.0393701).toFixed(2) });
  }
  return t('nowcast.rateMm', { value: mmh >= 1 ? Math.round(mmh) : mmh.toFixed(1) });
}
