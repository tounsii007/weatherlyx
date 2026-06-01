'use client';

import { useClimateNormal } from '@weatherlyx/api';
import { fmtTemp, type Units } from '@weatherlyx/shared';
import { MotionDiv, Surface } from '@weatherlyx/ui';
import { useReducedMotion } from 'framer-motion';
import { Minus, TrendingDown, TrendingUp } from 'lucide-react';
import { useTranslations } from 'next-intl';

import { useApi } from '@/lib/api-context';

/** Soft settle spring shared across the Aurora Deep card group. */
const springSoft = { type: 'spring', stiffness: 320, damping: 26, mass: 0.7 } as const;

interface ClimateCardProps {
  lat: number;
  lon: number;
  todayMin: number;
  todayMax: number;
  units: Units;
  locale: string;
}

/**
 * ClimateCard — "today vs. the last decade" context layer.
 *
 * Compares today's forecast high against the decadal normal for this calendar
 * day (from /v1/climate/normal) and states the delta in plain language. The
 * climate-change context the roadmap calls for, distilled to one honest line.
 * Self-hides while loading or when the archive lacks history for these coords.
 */
export function ClimateCard({ lat, lon, todayMin, todayMax, units, locale }: ClimateCardProps) {
  const api = useApi();
  const t = useTranslations();
  const reduce = useReducedMotion() ?? false;
  const { data } = useClimateNormal(api, lat, lon);
  if (!data) return null;

  const deltaC = todayMax - data.normalMax;
  const deltaDeg = units.temperature === 'f' ? deltaC * 1.8 : deltaC;
  const rounded = Math.round(deltaDeg);
  const warm = rounded >= 1;
  const cool = rounded <= -1;

  const tone = warm ? '#f97316' : cool ? '#38bdf8' : '#94a3b8';
  const Icon = warm ? TrendingUp : cool ? TrendingDown : Minus;
  const headline = warm
    ? t('climate.warmer', { value: Math.abs(rounded) })
    : cool
      ? t('climate.cooler', { value: Math.abs(rounded) })
      : t('climate.average');

  // Local scale for the two comparison bars.
  const lo = Math.min(todayMin, data.normalMin) - 1;
  const hi = Math.max(todayMax, data.normalMax) + 1;
  const span = Math.max(1, hi - lo);
  const pct = (v: number) => `${Math.round(((v - lo) / span) * 100)}%`;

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
          style={{ backgroundColor: `${tone}26`, color: tone }}
        >
          <Icon className="h-4 w-4" aria-hidden />
        </span>
        <div className="min-w-0 flex-1">
          <div className="text-[11px] font-semibold uppercase tracking-[0.16em] text-muted-fg">
            {t('climate.eyebrow', { baseline: data.baseline })}
          </div>
          <div className="font-display text-fluid-base font-semibold leading-tight tracking-tight-x">
            {headline}
          </div>
        </div>
      </div>

      {/* Two comparison bars — today's high vs the decadal normal high. */}
      <div className="mt-4 space-y-2.5">
        <CompareBar
          label={t('climate.today')}
          valueLabel={fmtTemp(todayMax, units, locale)}
          end={pct(todayMax)}
          color={tone}
          delay={0.05}
        />
        <CompareBar
          label={t('climate.normal')}
          valueLabel={fmtTemp(data.normalMax, units, locale)}
          end={pct(data.normalMax)}
          color="rgba(148,163,184,0.6)"
          delay={0.12}
        />
      </div>
    </Surface>
    </MotionDiv>
  );
}

function CompareBar({
  label,
  valueLabel,
  end,
  color,
  delay,
}: {
  label: string;
  valueLabel: string;
  end: string;
  color: string;
  delay: number;
}) {
  return (
    <div className="flex items-center gap-3">
      <span className="w-14 shrink-0 text-fluid-xs text-muted-fg">{label}</span>
      <div className="relative h-2.5 flex-1 overflow-hidden rounded-pill bg-white/5">
        <MotionDiv
          className="absolute inset-y-0 left-0 rounded-pill"
          style={{ background: color }}
          initial={{ width: 0 }}
          animate={{ width: end }}
          transition={{ delay, duration: 0.6, ease: [0.05, 0.7, 0.1, 1] }}
        />
      </div>
      <span className="w-12 shrink-0 text-right text-fluid-xs tabular-nums text-fg/80">
        {valueLabel}
      </span>
    </div>
  );
}
