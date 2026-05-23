import type { WeatherConditionCode } from '@weatherlyx/shared';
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
