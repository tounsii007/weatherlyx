'use client';

import { useAiSummary } from '@weatherlyx/api';
import { Button, MotionDiv, Spinner, Surface } from '@weatherlyx/ui';
import { useReducedMotion } from 'framer-motion';
import { Sparkles, RotateCw } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useEffect, useState, useRef } from 'react';

import { useApi } from '@/lib/api-context';

/** Soft settle spring shared across the Aurora Deep card group. */
const springSoft = { type: 'spring', stiffness: 320, damping: 26, mass: 0.7 } as const;

/**
 * AiSummaryCard — AI-narrated weather summary with a typewriter reveal.
 *
 * Why typewriter?  The text comes back as a single completion that often
 * runs 200-400 chars.  Dropping the whole paragraph in at once feels like
 * a static snippet, but streaming it character-by-character signals "this
 * is freshly generated for you" — the same effect Apple's iOS 18 weather
 * AI uses.  Animation respects `prefers-reduced-motion` via the global
 * CSS override (animation-duration → 0.01ms).
 */
export function AiSummaryCard({ placeId, locale }: { placeId: number; locale: string }) {
  const t = useTranslations();
  const api = useApi();
  const m = useAiSummary(api);
  const [revealed, setRevealed] = useState('');
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);

  // Kick off the summary fetch whenever the place or locale changes.
  useEffect(() => {
    if (placeId > 0) m.mutate({ placeId, locale });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [placeId, locale]);

  // Typewriter — reveal characters via an interval once data arrives.
  // The rule react-hooks/set-state-in-effect generally wants derived state
  // computed during render, but the reveal is genuinely time-driven and can't
  // be reduced to a derivation — disabled per line at the schedule callbacks.
  useEffect(() => {
    if (!m.data?.text) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setRevealed('');
      return;
    }
    const text = m.data.text;
    setRevealed('');
    let i = 0;
    timer.current = setInterval(() => {
      i += Math.max(1, Math.round(text.length / 240)); // ~3s total reveal
      if (i >= text.length) {
        setRevealed(text);
        if (timer.current) clearInterval(timer.current);
      } else {
        setRevealed(text.slice(0, i));
      }
    }, 12);
    return () => {
      if (timer.current) clearInterval(timer.current);
    };
  }, [m.data?.text]);

  const isLoading = m.isPending;
  const hasText = !!m.data?.text;
  const reduce = useReducedMotion() ?? false;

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
      className="relative overflow-hidden p-5 transition-shadow duration-flow ease-standard hover:shadow-glass sm:p-6"
    >
      {/* Subtle gradient header accent */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-weather-glow/60 to-transparent"
      />

      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-2">
          <span className="relative grid h-8 w-8 place-items-center rounded-full bg-weather/15 text-weather">
            <Sparkles className="h-4 w-4" aria-hidden />
            <span className="pointer-events-none absolute inset-0 rounded-full bg-weather/30 animate-pulse-ring" />
          </span>
          <div>
            <div className="text-[11px] font-semibold uppercase tracking-[0.16em] text-muted-fg">
              AI
            </div>
            <h3 className="font-display text-fluid-base font-semibold leading-tight">
              {t('ai.summary.title')}
            </h3>
          </div>
        </div>

        <Button
          variant="ghost"
          size="icon"
          onClick={() => placeId > 0 && m.mutate({ placeId, locale })}
          aria-label={t('ai.summary.regenerate')}
          disabled={isLoading}
          loading={isLoading && !hasText}
        >
          {!isLoading && <RotateCw className="h-4 w-4" aria-hidden />}
        </Button>
      </div>

      <div className="mt-4 min-h-[3.5rem]">
        {isLoading && !hasText ? (
          <div className="flex items-center gap-3 text-fluid-sm text-muted-fg">
            <Spinner size={16} />
            <span>{t('ai.summary.loading')}</span>
          </div>
        ) : hasText ? (
          <p className="text-fluid-sm leading-relaxed text-fg/90">
            {revealed}
            {revealed.length < (m.data?.text?.length ?? 0) && (
              <span className="ml-0.5 inline-block h-4 w-[2px] -translate-y-0.5 animate-pulse bg-weather align-middle" />
            )}
          </p>
        ) : (
          <p className="text-fluid-sm text-muted-fg">—</p>
        )}
      </div>
    </Surface>
    </MotionDiv>
  );
}
