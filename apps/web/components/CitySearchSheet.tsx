'use client';

import { usePlaceSearch } from '@weatherlyx/api';
import { motion, AnimatePresence, type MotionProps } from 'framer-motion';
import { Search, X } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useEffect, useRef, useState, type ComponentType, type HTMLAttributes, type MouseEvent } from 'react';

import { useApi } from '@/lib/api-context';
import { useUi } from '@/lib/store';

// framer-motion 11 + React 19: motion.div's generics widen to `unknown`, so
// className/style/etc fail strict typing. Cast to a properly typed component.
const MotionDiv = motion.div as unknown as ComponentType<HTMLAttributes<HTMLDivElement> & MotionProps>;

interface CitySearchSheetProps {
  onClose: () => void;
}

export function CitySearchSheet({ onClose }: CitySearchSheetProps) {
  const t = useTranslations();
  const api = useApi();
  const inputRef = useRef<HTMLInputElement>(null);
  const [q, setQ] = useState('');
  const debounced = useDebounced(q, 200);
  const lang = (typeof navigator !== 'undefined' && navigator.language?.slice(0, 2)) || 'en';
  const search = usePlaceSearch(api, debounced, lang);

  useEffect(() => {
    inputRef.current?.focus();
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <AnimatePresence>
      <MotionDiv
        className="fixed inset-0 z-50 flex justify-center bg-black/40 backdrop-blur"
        initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
        onClick={onClose}
      >
        <MotionDiv
          role="dialog" aria-modal="true"
          className="mt-16 w-full max-w-xl rounded-3xl border border-white/10 bg-card/95 p-4 shadow-glass"
          initial={{ y: -16, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: -16, opacity: 0 }}
          onClick={(e: MouseEvent<HTMLDivElement>) => e.stopPropagation()}
        >
          <div className="flex items-center gap-2 rounded-full border border-white/10 bg-white/5 px-3">
            <Search className="h-4 w-4 opacity-70" />
            <input
              ref={inputRef}
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder={t('search.placeholder')}
              className="w-full bg-transparent py-3 text-base outline-none placeholder:opacity-50"
              spellCheck={false}
              autoComplete="off"
            />
            <button onClick={onClose} className="opacity-60 hover:opacity-100">
              <X className="h-4 w-4" />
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
