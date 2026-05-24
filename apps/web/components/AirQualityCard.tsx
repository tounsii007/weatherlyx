'use client';

import type { AirQuality, AirQualityHour } from '@weatherlyx/shared';
import { MetricCard, SectionHeader, Surface } from '@weatherlyx/ui';
import { Flower2, Leaf, Sprout, Wind } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useMemo } from 'react';

interface AirQualityCardProps {
  data: AirQuality | null;
}

/**
 * AirQualityCard — AQI + pollutants + pollen breakdown, rendered as a
 * three-row pane below the metric bento. Hidden entirely when the provider
 * didn't return air-quality data (free tier on Open-Meteo lacks pollen for
 * regions outside Europe + parts of US).
 */
export function AirQualityCard({ data }: AirQualityCardProps) {
  const t = useTranslations();
  if (!data) return null;

  const { aqi, category, pm25, pm10, o3, no2, pollen } = data;
  const tone = aqiTone(category);
  const label = t.has(`airQuality.category.${category}`)
    ? t(`airQuality.category.${category}` as never)
    : prettifyCategory(category);

  const pollutants: Array<{ label: string; value: number | null; unit: string }> = [
    { label: 'PM2.5', value: pm25, unit: 'µg/m³' },
    { label: 'PM10',  value: pm10, unit: 'µg/m³' },
    { label: 'O₃',    value: o3,   unit: 'µg/m³' },
    { label: 'NO₂',   value: no2,  unit: 'µg/m³' },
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
            <Surface tier="2" radius="xl" className="px-3 py-2">
              <div className="mb-1 text-[10px] uppercase tracking-[0.14em] text-muted-fg">
                Next 24h
              </div>
              <AqiSparkline hours={data.hourly} />
            </Surface>
          )}
        </div>

        {/* Pollutant grid */}
        <Surface tier="2" radius="2xl" className="p-4">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {pollutants.map((p) => (
              <div key={p.label} className="rounded-xl bg-white/4 p-3">
                <div className="text-[11px] uppercase tracking-[0.14em] text-muted-fg">
                  {p.label}
                </div>
                <div className="mt-1 font-display text-fluid-lg tabular-nums leading-tight text-fg">
                  {p.value != null ? p.value.toFixed(1) : '—'}
                </div>
                <div className="text-[10px] text-muted-fg">{p.unit}</div>
              </div>
            ))}
          </div>
        </Surface>
      </div>

      {/* Pollen row — only render when the provider returned any pollen */}
      {pollen && (pollen.grass != null || pollen.tree != null || pollen.weed != null) && (
        <div className="mt-3 grid grid-cols-3 gap-3">
          <PollenTile label="Grass" value={pollen.grass} icon={<Sprout className="h-4 w-4" aria-hidden />} delay={0.06} />
          <PollenTile label="Tree"  value={pollen.tree}  icon={<Leaf className="h-4 w-4" aria-hidden />}   delay={0.10} />
          <PollenTile label="Weed"  value={pollen.weed}  icon={<Flower2 className="h-4 w-4" aria-hidden />} delay={0.14} />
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
function AqiSparkline({ hours }: { hours: AirQualityHour[] }) {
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
      <span className="text-[10px] tabular-nums text-muted-fg">peak {Math.round(peak)}</span>
    </div>
  );
}

function PollenTile({
  label, value, icon, delay,
}: { label: string; value: number | null; icon: React.ReactNode; delay: number }) {
  return (
    <MetricCard
      label={label}
      value={value != null ? `${value.toFixed(1)}` : '—'}
      hint={value != null ? pollenSeverity(value) : undefined}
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

/** Pollen scale (grains/m³) — using EAA/EAACI common bands. */
function pollenSeverity(v: number): string {
  if (v < 1)   return 'None';
  if (v < 10)  return 'Low';
  if (v < 50)  return 'Moderate';
  if (v < 200) return 'High';
  return 'Very high';
}

function pollenTone(v: number): 'success' | 'warning' | 'danger' | 'neutral' {
  if (v < 1)   return 'neutral';
  if (v < 10)  return 'success';
  if (v < 50)  return 'warning';
  return 'danger';
}
