import type {
  AirQuality,
  HourlyPoint,
  SourceMeta,
  WeatherConditionCode,
} from '@weatherlyx/shared';
import type { useTranslations } from 'next-intl';

export function uvHint(uv: number | null): string | undefined {
  if (uv == null) return undefined;
  if (uv >= 11) return 'Extreme';
  if (uv >= 8) return 'Very high';
  if (uv >= 6) return 'High';
  if (uv >= 3) return 'Moderate';
  return 'Low';
}

export function uvTone(uv: number | null): 'success' | 'warning' | 'danger' | 'neutral' {
  if (uv == null) return 'neutral';
  if (uv >= 8) return 'danger';
  if (uv >= 6) return 'warning';
  if (uv >= 3) return 'warning';
  return 'success';
}

export function conditionPhrase(
  code: WeatherConditionCode,
  t: ReturnType<typeof useTranslations>,
): string {
  return t(`conditions.${code}`);
}

/** Map normalised moon phase (0..1) to a unicode glyph + label. */
export function moonPhaseGlyph(phase: number | null): { symbol: string; label: string } {
  if (phase == null) return { symbol: '·', label: '—' };
  const buckets: { symbol: string; label: string }[] = [
    { symbol: '🌑', label: 'New moon' },
    { symbol: '🌒', label: 'Waxing crescent' },
    { symbol: '🌓', label: 'First quarter' },
    { symbol: '🌔', label: 'Waxing gibbous' },
    { symbol: '🌕', label: 'Full moon' },
    { symbol: '🌖', label: 'Waning gibbous' },
    { symbol: '🌗', label: 'Last quarter' },
    { symbol: '🌘', label: 'Waning crescent' },
  ];
  const idx = Math.min(buckets.length - 1, Math.round(phase * 8) % 8);
  return buckets[idx] ?? { symbol: '·', label: '—' };
}

/**
 * Illuminated fraction of the lunar disc, derived from the normalised phase
 * (0 = new, 0.5 = full, 1 = new again). Cosine model: illum = (1 − cos(2πφ))/2.
 * Returns an integer percentage 0..100.
 */
export function moonIllumination(phase: number | null): number | null {
  if (phase == null) return null;
  const frac = (1 - Math.cos(2 * Math.PI * phase)) / 2;
  return Math.round(frac * 100);
}

/** Human day-length string from a sunrise/sunset pair, e.g. "13h 24m". */
export function dayLengthLabel(sunrise: Date, sunset: Date): string {
  const ms = Math.max(0, sunset.getTime() - sunrise.getTime());
  const h = Math.floor(ms / 3_600_000);
  const m = Math.floor((ms % 3_600_000) / 60_000);
  return `${h}h ${m}m`;
}

export type PressureTrend = 'rising' | 'falling' | 'steady';

/** Compare current pressure with the value ~3 hours out. Returns null when we
 *  don't have enough data (no hourly, no pressure, etc.). */
export function pressureTrend(
  current: number | null,
  hourly: HourlyPoint[] | undefined,
): PressureTrend | null {
  if (current == null || !hourly || hourly.length < 4) return null;
  const future = hourly[3]?.pressure;
  if (future == null) return null;
  const delta = future - current;
  if (delta > 0.5) return 'rising';
  if (delta < -0.5) return 'falling';
  return 'steady';
}

export function trendLabel(
  trend: PressureTrend,
  t: ReturnType<typeof useTranslations>,
): string {
  const k = `weather.pressureTrend.${trend}`;
  return t.has(k) ? t(k as never) : trend;
}

/** Visibility band word from a kilometre reading. Aviation-ish thresholds kept
 *  generous so a clear day reads "Excellent" rather than merely "Good". */
export function visibilityCategory(km: number | null): string | undefined {
  if (km == null) return undefined;
  if (km >= 20) return 'Excellent';
  if (km >= 10) return 'Good';
  if (km >= 4) return 'Moderate';
  return 'Poor';
}

/** Hour (HH:mm in the user's locale) at which UV peaks today, plus its value.
 *  Scans the first ~24h of the hourly series. Returns null when UV is absent
 *  or never rises above 0 (e.g. polar night). */
export function peakUvHour(
  hourly: HourlyPoint[] | undefined,
  locale: string,
): { time: string; value: number } | null {
  if (!hourly || hourly.length === 0) return null;
  let best: HourlyPoint | null = null;
  for (const h of hourly.slice(0, 24)) {
    if (h.uvIndex == null) continue;
    if (best == null || h.uvIndex > (best.uvIndex ?? -1)) best = h;
  }
  if (best == null || best.uvIndex == null || best.uvIndex < 1) return null;
  const time = new Intl.DateTimeFormat(locale, { hour: '2-digit', minute: '2-digit' }).format(
    new Date(best.time),
  );
  return { time, value: Math.round(best.uvIndex) };
}

/** Identify the pollutant contributing most to poor air, normalising each
 *  species against a rough "unhealthy" reference concentration so they're
 *  comparable. Returns the display label of the dominant one, or null when no
 *  pollutant data is present. */
export function dominantPollutant(aq: AirQuality): string | null {
  // Reference ceilings (µg/m³, except CO in mg/m³) loosely tracking the upper
  // bound of the "moderate" band so the ratio expresses relative burden.
  const refs: Array<{ key: keyof AirQuality; label: string; ref: number }> = [
    { key: 'pm25', label: 'PM2.5', ref: 35 },
    { key: 'pm10', label: 'PM10', ref: 50 },
    { key: 'o3', label: 'O₃', ref: 100 },
    { key: 'no2', label: 'NO₂', ref: 100 },
    { key: 'so2', label: 'SO₂', ref: 75 },
    { key: 'co', label: 'CO', ref: 4000 },
  ];
  let winner: { label: string; ratio: number } | null = null;
  for (const { key, label, ref } of refs) {
    const v = aq[key];
    if (typeof v !== 'number') continue;
    const ratio = v / ref;
    if (winner == null || ratio > winner.ratio) winner = { label, ratio };
  }
  return winner?.label ?? null;
}

/**
 * Build the localized prop bundle for the (i18n-agnostic) `ForecastSource`
 * component. The relative-time unit ("4 minutes ago") is formatted by
 * `Intl.RelativeTimeFormat` for the active locale, then wrapped in the
 * translated "updated {value}" phrase so both the wording and the number agree
 * with the visitor's language.
 */
export function localizedSourceLabels(
  t: ReturnType<typeof useTranslations>,
  locale: string,
  meta: SourceMeta,
): { sourceLabel: string; blendedLabel: string; cachedLabel: string; updatedLabel: string } {
  return {
    sourceLabel: t('forecast.source.label'),
    blendedLabel: t('forecast.source.blended'),
    cachedLabel: t('forecast.source.cached'),
    updatedLabel: localizedUpdated(t, locale, meta.ageSeconds),
  };
}

function localizedUpdated(
  t: ReturnType<typeof useTranslations>,
  locale: string,
  ageSeconds: number,
): string {
  const min = Math.round(ageSeconds / 60);
  if (min < 1) return t('forecast.source.updatedJustNow');
  let rtf: Intl.RelativeTimeFormat;
  try {
    rtf = new Intl.RelativeTimeFormat(locale, { numeric: 'auto' });
  } catch {
    rtf = new Intl.RelativeTimeFormat('en', { numeric: 'auto' });
  }
  if (min >= 60) {
    const h = Math.round(min / 60);
    return t('forecast.source.updatedHours', { value: rtf.format(-h, 'hour') });
  }
  return t('forecast.source.updatedMinutes', { value: rtf.format(-min, 'minute') });
}
