'use client';

import { usePlaceSearch } from '@weatherlyx/api';
import { motion, AnimatePresence, type MotionProps } from 'framer-motion';
import { Search, X } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useEffect, useRef, useState, type ComponentType, type HTMLAttributes, type MouseEvent, type RefAttributes } from 'react';

import { useApi } from '@/lib/api-context';
import { useUi } from '@/lib/store';

// framer-motion 11 + React 19: motion.div's generics widen to `unknown`, so
// className/style/etc fail strict typing. Cast to a properly typed component
// that retains ref-forwarding (the dialog needs a ref for its focus trap).
const MotionDiv = motion.div as unknown as ComponentType<
  HTMLAttributes<HTMLDivElement> & MotionProps & RefAttributes<HTMLDivElement>
>;

interface CitySearchSheetProps {
  onClose: () => void;
}

export function CitySearchSheet({ onClose }: CitySearchSheetProps) {
  const t = useTranslations();
  const api = useApi();
  const dialogRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const titleId = 'city-search-title';
  const [q, setQ] = useState('');
  const debounced = useDebounced(q, 200);
  const lang = (typeof navigator !== 'undefined' && navigator.language?.slice(0, 2)) || 'en';
  const search = usePlaceSearch(api, debounced, lang);

  useEffect(() => {
    // Remember the element that had focus when the dialog opened so we can
    // restore it on close (the usual screen-reader and keyboard-nav norm).
    const previouslyFocused = (typeof document !== 'undefined' ? document.activeElement : null) as HTMLElement | null;
    inputRef.current?.focus();

    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
        return;
      }
      if (e.key !== 'Tab') return;
      // Focus trap: keep Tab/Shift+Tab cycling inside the dialog.
      const root = dialogRef.current;
      if (!root) return;
      const focusable = root.querySelectorAll<HTMLElement>(
        'a[href], button:not([disabled]), textarea:not([disabled]), input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])',
      );
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (!first || !last) return;
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
      previouslyFocused?.focus?.();
    };
  }, [onClose]);

  return (
    <AnimatePresence>
      {/*
        DOM structure note: the backdrop and the dialog are visual siblings
        (the inner MotionDiv is technically a child for click-outside, but it
        has no `aria-hidden` ancestor).

        Earlier this file gave the backdrop `aria-hidden="true"`. That hid the
        dialog along with it (an aria-hidden ancestor removes the whole subtree
        from the a11y tree), which:
          - broke Playwright's `getByRole('dialog')` — no dialog in the tree;
          - tripped axe's `aria-hidden-focus` rule — the focused <input> sat
            inside an aria-hidden region.

        Dropping `aria-hidden` from the wrapper is enough: the inner element
        keeps `role="dialog"` + `aria-modal="true"`, so assistive tech still
        treats it as the active modal, and Playwright can see it.
      */}
      <MotionDiv
        className="fixed inset-0 z-50 flex justify-center bg-black/40 backdrop-blur motion-reduce:bg-black/60"
        initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
        onClick={onClose}
      >
        <MotionDiv
          ref={dialogRef}
          role="dialog"
          aria-modal="true"
          aria-labelledby={titleId}
          className="mt-16 w-full max-w-xl rounded-3xl border border-white/10 bg-card/95 p-4 shadow-glass"
          initial={{ y: -16, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: -16, opacity: 0 }}
          onClick={(e: MouseEvent<HTMLDivElement>) => e.stopPropagation()}
        >
          <h2 id={titleId} className="sr-only">{t('search.placeholder')}</h2>
          <div className="flex items-center gap-2 rounded-full border border-white/10 bg-white/5 px-3">
            <Search className="h-4 w-4 opacity-70" aria-hidden="true" />
            <input
              ref={inputRef}
              type="search"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder={t('search.placeholder')}
              aria-label={t('search.placeholder')}
              className="w-full bg-transparent py-3 text-base outline-none placeholder:opacity-50"
              spellCheck={false}
              autoComplete="off"
            />
            <button
              type="button"
              onClick={onClose}
              aria-label={t.has('search.close') ? t('search.close') : 'Close search'}
              className="rounded-full p-1 opacity-60 hover:opacity-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>

          <ul className="mt-3 max-h-[60vh] overflow-y-auto">
            {(search.data ?? []).map((p) => (
              <li key={p.id}>
                <button
                  className="w-full rounded-xl px-3 py-2.5 text-left hover:bg-white/5 flex items-center justify-between gap-3"
                  onClick={() => {
                    useUi.getState().addFavorite(p);
                    onClose();
                  }}
                >
                  <div>
                    <div className="font-medium">{p.name}</div>
                    <div className="text-xs opacity-60">
                      {[p.admin1, p.country].filter(Boolean).join(' · ')}
                    </div>
                  </div>
                  {p.distanceKm ? (
                    <div className="text-xs opacity-50 tabular-nums">{Math.round(p.distanceKm)} km</div>
                  ) : null}
                </button>
              </li>
            ))}
            {q.trim().length > 1 && (search.data?.length ?? 0) === 0 && !search.isFetching ? (
              <li className="px-3 py-6 text-center text-sm opacity-60">{t('search.empty')}</li>
            ) : null}
          </ul>
        </MotionDiv>
      </MotionDiv>
    </AnimatePresence>
  );
}

function useDebounced<T>(value: T, ms = 200): T {
  const [v, setV] = useState(value);
  useEffect(() => { const id = setTimeout(() => setV(value), ms); return () => clearTimeout(id); }, [value, ms]);
  return v;
}
