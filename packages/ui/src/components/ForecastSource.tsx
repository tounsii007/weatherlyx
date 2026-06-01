'use client';

import type { SourceMeta } from '@weatherlyx/shared';
import { useReducedMotion } from 'framer-motion';
import { Radio, Sparkles } from 'lucide-react';

import { cn } from '../cn';
import { MotionDiv } from '../motion';

export interface ForecastSourceProps {
  /** Provenance block from WeatherResponse.meta. */
  meta: SourceMeta;
  /** BCP-47 locale for the relative "updated N min ago" phrasing. */
  locale: string;
  /** Override the leading "Source:" label for localization. */
  sourceLabel?: string;
  /** Override the "high-confidence (blended)" chip text. */
  blendedLabel?: string;
  /** Override the "cached" note shown when the reading is stale. */
  cachedLabel?: string;
  /**
   * Fully-resolved "updated N min ago" phrase. When provided it replaces the
   * built-in English `relativeAge()` formatting, letting the host app localize
   * both the wording and the relative-time unit via next-intl. The built-in
   * fallback is kept for non-i18n callers (Storybook, tests).
   */
  updatedLabel?: string;
  className?: string;
}

/** Detects ensemble provenance like `ensemble(open-meteo+gfs)`. */
function parseEnsemble(source: string): { isEnsemble: boolean; members: string[] } {
  if (!source.startsWith('ensemble')) return { isEnsemble: false, members: [] };
  const inner = source.match(/\(([^)]*)\)/)?.[1] ?? '';
  const members = inner
    .split('+')
    .map((m) => m.trim())
    .filter(Boolean);
  return { isEnsemble: true, members };
}

/** Turns a provider id into a friendlier display name (`open-meteo` → `Open-Meteo`). */
function prettySource(source: string): string {
  const { isEnsemble, members } = parseEnsemble(source);
  if (isEnsemble) {
    return members.length > 0 ? members.map(titleCaseProvider).join(' + ') : 'blended';
  }
  return titleCaseProvider(source);
}

function titleCaseProvider(id: string): string {
  return id
    .split(/[-_]/)
    .map((w) => (w.length <= 3 ? w.toUpperCase() : w.charAt(0).toUpperCase() + w.slice(1)))
    .join('-');
}

/** Locale-aware "updated N min ago" from an age in seconds. */
function relativeAge(ageSeconds: number, locale: string): string {
  const min = Math.round(ageSeconds / 60);
  if (min < 1) return 'updated just now';
  let rtf: Intl.RelativeTimeFormat;
  try {
    rtf = new Intl.RelativeTimeFormat(locale, { numeric: 'auto' });
  } catch {
    rtf = new Intl.RelativeTimeFormat('en', { numeric: 'auto' });
  }
  if (min >= 60) {
    const h = Math.round(min / 60);
    return `updated ${rtf.format(-h, 'hour')}`;
  }
  return `updated ${rtf.format(-min, 'minute')}`;
}

/**
 * ForecastSource — an unobtrusive provenance line for the dashboard footer.
 *
 * Renders, e.g. "Source: Open-Meteo · updated 4 min ago" and, when the reading
 * was blended across providers (`meta.source` starts with `ensemble`), a quiet
 * "high-confidence (blended)" chip. A "cached" note appears when the upstream
 * call fell back to a stored reading (`meta.stale`).
 *
 * Kept deliberately muted so it reads as metadata, never a headline.
 */
export function ForecastSource({
  meta,
  locale,
  sourceLabel = 'Source',
  blendedLabel = 'high-confidence (blended)',
  cachedLabel = 'cached',
  updatedLabel,
  className,
}: ForecastSourceProps) {
  const reduce = useReducedMotion() ?? false;
  const { isEnsemble, members } = parseEnsemble(meta.source);
  const name = prettySource(meta.source);
  const age = updatedLabel ?? relativeAge(meta.ageSeconds, locale);

  // Surface the fallback chain (e.g. when the primary provider timed out and we
  // dropped to a secondary) in the title attribute for the curious, without
  // cluttering the line itself.
  const chainTitle =
    meta.fallbackChain.length > 1
      ? `Resolved via: ${meta.fallbackChain.join(' → ')}`
      : `Provider: ${meta.source}`;

  return (
    <MotionDiv
      initial={reduce ? false : { opacity: 0, y: 4 }}
      animate={{ opacity: 1, y: 0 }}
      transition={reduce ? { duration: 0 } : { duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
      className={cn(
        'flex flex-wrap items-center justify-center gap-x-2 gap-y-1.5 px-2 py-1 text-fluid-xs text-muted-fg/80',
        className,
      )}
    >
      <span className="inline-flex items-center gap-1.5" title={chainTitle}>
        <Radio className="h-3 w-3 opacity-70" aria-hidden />
        <span>
          {sourceLabel}: <span className="font-medium text-muted-fg">{name}</span>
        </span>
      </span>

      <span aria-hidden className="opacity-40">
        ·
      </span>

      <span className="tabular-nums">{age}</span>

      {meta.stale && (
        <>
          <span aria-hidden className="opacity-40">
            ·
          </span>
          <span className="text-warning/80">{cachedLabel}</span>
        </>
      )}

      {isEnsemble && (
        <span
          className={cn(
            'inline-flex items-center gap-1 rounded-pill border border-weather/25 bg-weather-soft',
            'px-2 py-0.5 text-[10px] font-medium tracking-wide text-weather',
          )}
          title={
            members.length > 0
              ? `Blended from ${members.length} models: ${members.join(', ')}`
              : 'Blended across multiple models'
          }
        >
          <Sparkles className="h-2.5 w-2.5" aria-hidden />
          {blendedLabel}
        </span>
      )}
    </MotionDiv>
  );
}
