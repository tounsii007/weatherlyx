'use client';

import type { AirQuality, AirQualityHour } from '@weatherlyx/shared';
import { cn, MetricCard, MotionDiv, SectionHeader, Surface } from '@weatherlyx/ui';
import { useReducedMotion } from 'framer-motion';
import { Flower2, HeartPulse, Leaf, Sprout, Wind } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useMemo } from 'react';

import { dominantPollutant } from './city/weather-helpers';

interface AirQualityCardProps {
  data: AirQuality | null;
}

/** Soft settle spring shared across the Aurora Deep card group. */
const springSoft = { type: 'spring', stiffness: 320, damping: 26, mass: 0.7 } as const;

/**
 * AirQualityCard — AQI + pollutants + pollen breakdown, rendered as a
 * three-row pane below the metric bento. Hidden entirely when the provider
 * didn't return air-quality data (free tier on Open-Meteo lacks pollen for
 * regions outside Europe + parts of US).
 */
export function AirQualityCard({ data }: AirQualityCardProps) {
  const t = useTranslations();
  const reduce = useReducedMotion() ?? false;
  if (!data) return null;

  const { aqi, category, pm25, pm10, o3, no2, so2, co, pollen } = data;
  const tone = aqiTone(category);
  const label = t.has(`airQuality.category.${category}`)
    ? t(`airQuality.category.${category}` as never)
    : prettifyCategory(category);

  // One-line, category-driven health line + the species carrying the most
  // burden right now (used to spotlight a single tile in the grid). On a
  // genuinely clean day we skip the spotlight so we don't dramatise a
  // near-zero reading.
  const guidance = t.has(`airQuality.guidance.${category}`)
    ? t(`airQuality.guidance.${category}` as never)
    : '';
  const dominant = category === 'good' ? null : dominantPollutant(data);

  const pollutants: Array<{ label: string; value: number | null; unit: string }> = [
    { label: 'PM2.5', value: pm25, unit: 'µg/m³' },
    { label: 'PM10',  value: pm10, unit: 'µg/m³' },
    { label: 'O₃',    value: o3,   unit: 'µg/m³' },
    { label: 'NO₂',   value: no2,  unit: 'µg/m³' },
    { label: 'SO₂',   value: so2,  unit: 'µg/m³' },
    { label: 'CO',    value: co,   unit: 'µg/m³' },
  ];

  return (
    <section aria-labelledby="aq-heading">
      <SectionHeader
        eyebrow={t.has('airQuality.eyebrow') ? t('airQuality.eyebrow' as never) : 'Air & pollen'}
        title={t.has('airQuality.title') ? t('airQuality.title' as never) : 'Air quality'}
      />

      <div className="grid gap-3 md:grid-cols-[1fr_2fr]">
        {/* Headline AQI tile with 24h sparkline beneath it.
            We stack them as two grid rows in a single cell so they share a
            visual column without nesting Surfaces. */}
        <div className="grid gap-2">
          <MetricCard
            label="AQI"
            value={String(Math.round(aqi))}
            hint={label}
            icon={<Wind className="h-4 w-4" aria-hidden />}
            progress={Math.min(1, aqi / 100)}
            tone={tone}
            delay={0.02}
          />
          {data.hourly && data.hourly.length > 1 && (
            <Surface
              tier="2"
              radius="xl"
              className="px-3 py-2 transition-shadow duration-flow ease-standard hover:shadow-glass"
            >
              <div className="mb-1 text-[10px] uppercase tracking-[0.14em] text-muted-fg">
                {t.has('airQuality.next24h') ? t('airQuality.next24h' as never) : 'Next 24h'}
              </div>
              <AqiSparkline hours={data.hourly} t={t} />
            </Surface>
          )}
        </div>

        {/* Pollutant grid + health guidance */}
        <Surface
          tier="2"
          radius="2xl"
          className="p-4 transition-shadow duration-flow ease-standard hover:shadow-glass"
        >
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            {pollutants.map((p, i) => {
              const isDominant = dominant === p.label && p.value != null;
              return (
                <MotionDiv
                  key={p.label}
                  initial={reduce ? false : { opacity: 0, y: 8, scale: 0.96 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  transition={reduce ? { duration: 0 } : { ...springSoft, delay: 0.04 * i }}
                  {...(reduce ? {} : { whileHover: { y: -2, scale: 1.02, transition: springSoft } })}
                  className={cn(
                    'relative rounded-xl p-3 will-change-transform',
                    isDominant
                      ? 'bg-weather-soft ring-1 ring-weather/40'
                      : 'bg-white/4',
                  )}
                >
                  <div className="flex items-center justify-between gap-1">
                    <span className={cn(
                      'text-[11px] uppercase tracking-[0.14em]',
                      isDominant ? 'text-weather' : 'text-muted-fg',
                    )}>
                      {p.label}
                    </span>
                    {isDominant && (
                      <span className="rounded-pill bg-weather/15 px-1.5 py-0.5 text-[9px] font-medium uppercase tracking-[0.1em] text-weather">
                        {t.has('airQuality.dominant') ? t('airQuality.dominant' as never) : 'Main'}
                      </span>
                    )}
                  </div>
                  <div className="mt-1 font-display text-fluid-lg tabular-nums leading-tight text-fg">
                    {p.value != null ? p.value.toFixed(1) : '—'}
                  </div>
                  <div className="text-[10px] text-muted-fg">{p.unit}</div>
                </MotionDiv>
              );
            })}
          </div>

          {/* Plain-language health line, tied to the AQI category. */}
          <div className="mt-3 flex items-start gap-2 border-t border-white/8 pt-3 text-fluid-xs text-muted-fg">
            <HeartPulse className={cn('mt-0.5 h-3.5 w-3.5 shrink-0', toneText(tone))} aria-hidden />
            <span>{guidance}</span>
          </div>
        </Surface>
      </div>

      {/* Pollen row — only render when the provider returned any pollen */}
      {pollen && (pollen.grass != null || pollen.tree != null || pollen.weed != null) && (
        <div className="mt-3 grid grid-cols-3 gap-3">
          <PollenTile label={t('airQuality.pollen.grass')} value={pollen.grass} icon={<Sprout className="h-4 w-4" aria-hidden />} delay={0.06} t={t} />
          <PollenTile label={t('airQuality.pollen.tree')}  value={pollen.tree}  icon={<Leaf className="h-4 w-4" aria-hidden />}   delay={0.10} t={t} />
          <PollenTile label={t('airQuality.pollen.weed')}  value={pollen.weed}  icon={<Flower2 className="h-4 w-4" aria-hidden />} delay={0.14} t={t} />
        </div>
      )}
    </section>
  );
}

/**
 * AqiSparkline — 60×16 SVG line chart of the next-24h AQI series.
 *
 * Color of the stroke shifts based on the *peak* AQI in the window so a calm
 * afternoon followed by an evening spike turns the line warning-orange rather
 * than hiding the bump in a neutral palette.
 */
type Translate = ReturnType<typeof useTranslations>;

function AqiSparkline({ hours, t }: { hours: AirQualityHour[]; t: Translate }) {
  const { path, peak, stroke } = useMemo(() => {
    const values = hours.map((h) => h.aqi).filter((v): v is number => v != null);
    if (values.length < 2) return { path: '', peak: 0, stroke: 'currentColor' };

    const W = 200;
    const H = 28;
    const min = Math.min(...values);
    const max = Math.max(...values);
    const range = Math.max(20, max - min); // floor so flat lines aren't a blob

    const pts = hours.map((h, i) => {
      const v = h.aqi ?? min;
      const x = (i / (hours.length - 1)) * W;
      const y = H - ((v - min) / range) * H;
      return [x, y] as const;
    });

    const path = pts
      .map(([x, y], i) => (i === 0 ? `M ${x.toFixed(1)},${y.toFixed(1)}` : `L ${x.toFixed(1)},${y.toFixed(1)}`))
      .join(' ');

    const stroke =
      max > 100 ? 'hsl(var(--danger))'
        : max > 60 ? 'hsl(var(--warning))'
        : max > 40 ? 'hsl(var(--info))'
        : 'hsl(var(--success))';

    return { path, peak: max, stroke };
  }, [hours]);

  if (!path) return null;

  return (
    <div className="flex items-center gap-2">
      <svg viewBox="0 0 200 28" className="h-4 flex-1" aria-hidden>
        <path d={path} fill="none" stroke={stroke} strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
      <span className="text-[10px] tabular-nums text-muted-fg">
        {t.has('airQuality.peak')
          ? t('airQuality.peak' as never, { value: Math.round(peak) } as never)
          : `peak ${Math.round(peak)}`}
      </span>
    </div>
  );
}

function PollenTile({
  label, value, icon, delay, t,
}: { label: string; value: number | null; icon: React.ReactNode; delay: number; t: Translate }) {
  const hint =
    value != null
      ? t(`airQuality.pollen.severity.${pollenSeverityKey(value)}` as never)
      : undefined;
  return (
    <MetricCard
      label={label}
      value={value != null ? `${value.toFixed(1)}` : '—'}
      hint={hint}
      icon={icon}
      tone={value != null ? pollenTone(value) : 'neutral'}
      delay={delay}
    />
  );
}

function aqiTone(c: AirQuality['category']): 'success' | 'warning' | 'danger' | 'neutral' | 'info' {
  switch (c) {
    case 'good':            return 'success';
    case 'moderate':        return 'info';
    case 'unhealthy-sg':    return 'warning';
    case 'unhealthy':
    case 'very-unhealthy':
    case 'hazardous':       return 'danger';
    default:                return 'neutral';
  }
}

/** Static tone→text-color map. Spelled out (not interpolated) so Tailwind's
 *  content scanner keeps the classes in the build. */
function toneText(tone: 'success' | 'warning' | 'danger' | 'neutral' | 'info'): string {
  switch (tone) {
    case 'success': return 'text-success';
    case 'warning': return 'text-warning';
    case 'danger':  return 'text-danger';
    case 'info':    return 'text-info';
    default:        return 'text-muted-fg';
  }
}

function prettifyCategory(c: AirQuality['category']): string {
  switch (c) {
    case 'good':           return 'Good';
    case 'moderate':       return 'Moderate';
    case 'unhealthy-sg':   return 'Unhealthy for sensitive groups';
    case 'unhealthy':      return 'Unhealthy';
    case 'very-unhealthy': return 'Very unhealthy';
    case 'hazardous':      return 'Hazardous';
  }
}

/** Pollen scale (grains/m³) — using EAA/EAACI common bands. Returns the message
 *  key suffix under `airQuality.pollen.severity.*`. */
function pollenSeverityKey(v: number): 'none' | 'low' | 'moderate' | 'high' | 'very-high' {
  if (v < 1)   return 'none';
  if (v < 10)  return 'low';
  if (v < 50)  return 'moderate';
  if (v < 200) return 'high';
  return 'very-high';
}

function pollenTone(v: number): 'success' | 'warning' | 'danger' | 'neutral' {
  if (v < 1)   return 'neutral';
  if (v < 10)  return 'success';
  if (v < 50)  return 'warning';
  return 'danger';
}
