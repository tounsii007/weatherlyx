'use client';

import { usePlaceSearch } from '@weatherlyx/api';
import { MotionLi, MotionUl, Sheet, Spinner, useToast } from '@weatherlyx/ui';
import { motion, type MotionProps, type Variants, useReducedMotion } from 'framer-motion';
import { Clock, MapPin, Search } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useEffect, useRef, useState, type ButtonHTMLAttributes, type ComponentType } from 'react';

import { useApi } from '@/lib/api-context';
import { useUi } from '@/lib/store';

/** Soft press spring — matches the iteration-1 card tap feedback. */
const pressSpring = { type: 'spring', stiffness: 320, damping: 26, mass: 0.7 } as const;

/**
 * Locally-typed motion.button. The shared `MotionButton` is typed via
 * `HTMLAttributes` (not `ButtonHTMLAttributes`), which drops `type`; retyping
 * with `ButtonHTMLAttributes & MotionProps` lets `type="button"` plus the
 * press spring coexist. Same `as unknown as` retype the package uses for
 * framer-motion 11 + React 19 (see HeroWeather's MotionFx).
 */
const MotionButton = motion.button as unknown as ComponentType<
  ButtonHTMLAttributes<HTMLButtonElement> & MotionProps
>;

/** Container/item variants drive a clean cascade: the list orchestrates a
 *  small per-row delay instead of each row hard-coding its own `delay`. */
const listVariants: Variants = {
  hidden: {},
  show: { transition: { staggerChildren: 0.035, delayChildren: 0.02 } },
};
const rowVariants: Variants = {
  hidden: { opacity: 0, y: 8 },
  show: { opacity: 1, y: 0, transition: { duration: 0.28, ease: [0.22, 1, 0.36, 1] } },
};

interface CitySearchSheetProps {
  open: boolean;
  onClose: () => void;
}

/**
 * CitySearchSheet — debounced place search overlay.
 *
 * Wraps the shared `<Sheet>` primitive (focus trap, scroll lock, ESC + click
 * outside) so the focus management lives in one place across the app.
 * Adds the actual search UX on top:
 *   - autofocused input with the search icon
 *   - 200ms debounce
 *   - staggered list reveal (Framer Motion)
 *   - inline distance chips when the API returns `distanceKm`
 *   - keyboard ArrowDown/Enter to pick the highlighted row
 */
export function CitySearchSheet({ open, onClose }: CitySearchSheetProps) {
  const t = useTranslations();
  const api = useApi();
  const toast = useToast();
  const reduce = useReducedMotion() ?? false;
  const inputRef = useRef<HTMLInputElement>(null);

  // Motion prop bundles built as conditional spreads so the keys are ABSENT
  // (never `undefined`) when reduced — required under exactOptionalPropertyTypes.
  const listMotion = reduce
    ? {}
    : { variants: listVariants, initial: 'hidden' as const, animate: 'show' as const };
  const rowMotion = reduce ? {} : { variants: rowVariants };
  const tapMotion = reduce ? {} : { whileTap: { scale: 0.98, transition: pressSpring } };
  const [q, setQ] = useState('');
  const [hoverIdx, setHoverIdx] = useState(0);
  const debounced = useDebounced(q, 200);
  const lang = (typeof navigator !== 'undefined' && navigator.language?.slice(0, 2)) || 'en';
  // Bias matches by distance from the user's last known coordinates so
  // typing "Berl" near Berlin returns Berlin first instead of Berlevåg.
  // The store keeps lastGeo from the home page's geolocation prompt.
  const lastGeo = useUi((s) => s.lastGeo);
  const near = lastGeo ? { lat: lastGeo.lat, lon: lastGeo.lon } : null;
  const search = usePlaceSearch(api, debounced, lang, near);
  const results = search.data ?? [];

  // Recents from localStorage-backed store, only shown when the input is
  // empty so they don't fight live search results for screen space.
  const recents = useUi((s) => s.recents);
  const clearRecents = useUi((s) => s.clearRecents);
  const showRecents = q.trim().length === 0 && recents.length > 0;

  // Reset query when the sheet closes — legitimate prop-driven state sync,
  // not derivable during render (the user typed into it between opens).
  useEffect(() => {
    if (!open) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setQ('');
      setHoverIdx(0);
    }
  }, [open]);

  // Refocus the input when the sheet opens (delay one frame to wait for mount)
  useEffect(() => {
    if (!open) return;
    const id = requestAnimationFrame(() => inputRef.current?.focus());
    return () => cancelAnimationFrame(id);
  }, [open]);

  function pick(p: (typeof results)[number]) {
    const store = useUi.getState();
    store.addFavorite(p);
    // Also push into recents so the next time the user opens the sheet they
    // can re-pick this place in one tap without typing.
    store.pushRecent(p);
    onClose();
    // Surface the action so the user knows it landed (no implicit page nav).
    toast.push({
      tone: 'success',
      title: `${p.name} added`,
      description: 'Open the Compare tab to see it next to your other places.',
      action: {
        label: 'Undo',
        onClick: () => useUi.getState().removeFavorite(p.id),
      },
    });
  }

  function onKey(e: React.KeyboardEvent<HTMLDivElement>) {
    if (results.length === 0) return;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setHoverIdx((i) => (i + 1) % results.length);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setHoverIdx((i) => (i - 1 + results.length) % results.length);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      const hit = results[hoverIdx];
      if (hit) pick(hit);
    }
  }

  return (
    <Sheet
      open={open}
      onClose={onClose}
      position="bottom"
      title={t('search.placeholder')}
      showHeader={false}
    >
      <div onKeyDown={onKey} className="p-4">
        {/* Input row */}
        <div className="flex items-center gap-2 rounded-pill border border-white/10 bg-surface-1/80 px-4 py-1 backdrop-blur-glass focus-within:border-weather/50 focus-within:shadow-glow-sm">
          <Search className="h-4 w-4 text-fg/60" aria-hidden />
          <input
            ref={inputRef}
            type="search"
            value={q}
            onChange={(e) => { setQ(e.target.value); setHoverIdx(0); }}
            placeholder={t('search.placeholder')}
            aria-label={t('search.placeholder')}
            className="w-full bg-transparent py-2.5 text-fluid-base outline-none placeholder:text-muted-fg"
            spellCheck={false}
            autoComplete="off"
          />
          {search.isFetching && <Spinner size={14} />}
        </div>

        {/* Recents — shown only when the input is empty. Tapping a row
            re-favorites the place (idempotent) and closes the sheet. */}
        {showRecents && (
          <div className="mt-3">
            <div className="flex items-center justify-between px-2 pb-1">
              <span className="text-[11px] font-medium uppercase tracking-[0.16em] text-muted-fg">
                {t('search.recent')}
              </span>
              <button
                type="button"
                onClick={() => clearRecents()}
                className="text-[11px] text-muted-fg hover:text-fg transition-colors"
              >
                {t.has('search.clearRecent') ? t('search.clearRecent' as never) : 'Clear'}
              </button>
            </div>
            <ul role="list" className="space-y-0.5">
              {recents.map((p) => (
                <li key={`recent-${p.id}`}>
                  <button
                    type="button"
                    onClick={() => pick(p)}
                    className="flex w-full items-center gap-3 rounded-xl px-3 py-2 text-left hover:bg-surface-2/60 transition-colors"
                  >
                    <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-white/8 text-fg/70">
                      <Clock className="h-3.5 w-3.5" aria-hidden />
                    </span>
                    <div className="min-w-0">
                      <div className="truncate text-fluid-sm text-fg">{p.name}</div>
                      <div className="truncate text-fluid-xs text-muted-fg">
                        {[p.admin1, p.country].filter(Boolean).join(' · ')}
                      </div>
                    </div>
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}

        {/* Result list — the list orchestrates a staggered reveal of its rows
            via Framer variants. Re-keying on the active query replays the
            cascade whenever the result set changes. */}
        <MotionUl
          key={reduce ? 'static' : debounced}
          role="listbox"
          aria-label={t('search.placeholder')}
          className="mt-3 max-h-[50vh] overflow-y-auto scrollbar-soft"
          {...listMotion}
        >
          {results.map((p, i) => (
            <MotionLi key={p.id} {...rowMotion}>
              <MotionButton
                type="button"
                role="option"
                aria-selected={i === hoverIdx}
                onMouseEnter={() => setHoverIdx(i)}
                onClick={() => pick(p)}
                {...tapMotion}
                className={[
                  'flex w-full items-center justify-between gap-3 rounded-xl px-3 py-2.5 text-left',
                  'transition-colors duration-swift',
                  i === hoverIdx ? 'bg-surface-3/80' : 'hover:bg-surface-2/60',
                ].join(' ')}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-weather/15 text-weather">
                    <MapPin className="h-4 w-4" aria-hidden />
                  </span>
                  <div className="min-w-0">
                    <div className="truncate font-medium text-fg">{p.name}</div>
                    <div className="truncate text-fluid-xs text-muted-fg">
                      {[p.admin1, p.country].filter(Boolean).join(' · ')}
                    </div>
                  </div>
                </div>
                {p.distanceKm ? (
                  <div className="shrink-0 rounded-pill border border-white/10 bg-white/5 px-2 py-0.5 text-[11px] tabular-nums text-fg/70">
                    {Math.round(p.distanceKm)} km
                  </div>
                ) : null}
              </MotionButton>
            </MotionLi>
          ))}

          {q.trim().length > 1 && results.length === 0 && !search.isFetching && (
            <li className="px-3 py-10 text-center">
              <div className="mx-auto grid h-12 w-12 place-items-center rounded-full bg-surface-2/60 text-muted-fg">
                <Search className="h-5 w-5" aria-hidden />
              </div>
              <div className="mt-3 text-fluid-sm text-muted-fg">{t('search.empty')}</div>
            </li>
          )}
        </MotionUl>
      </div>
    </Sheet>
  );
}

function useDebounced<T>(value: T, ms = 200): T {
  const [v, setV] = useState(value);
  useEffect(() => { const id = setTimeout(() => setV(value), ms); return () => clearTimeout(id); }, [value, ms]);
  return v;
}
