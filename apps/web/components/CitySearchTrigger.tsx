'use client';

import { Search } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useEffect, useState } from 'react';

import { CitySearchSheet } from './CitySearchSheet';

/**
 * CitySearchTrigger — collapsible search affordance.
 *
 * Renders as a glass pill on phones (shows the search icon only above the
 * `sm:` breakpoint adds the placeholder text and the ⌘K/Ctrl+K shortcut
 * chip).  Pressing ⌘K (macOS) or Ctrl+K (others) opens the search sheet
 * from anywhere on the page — same convention as Notion, Linear, GitHub.
 */
export function CitySearchTrigger() {
  const t = useTranslations();
  const [open, setOpen] = useState(false);
  const [isMac, setIsMac] = useState(false);

  useEffect(() => {
    // Browser-only detection — not derivable from props/state.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setIsMac(/Mac|iPhone|iPad/i.test(navigator.userAgent));
    function onKey(e: KeyboardEvent) {
      const modifier = e.metaKey || e.ctrlKey;
      if (modifier && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setOpen(true);
      }
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label={t('search.placeholder')}
        className={[
          'group inline-flex items-center gap-2 rounded-pill border border-white/10 bg-surface-2/60 px-3 py-2',
          'text-fluid-sm text-fg/70 backdrop-blur-glass',
          'transition-all duration-swift ease-standard',
          'hover:border-white/20 hover:bg-surface-3/70 hover:text-fg',
          'active:scale-[0.97]',
        ].join(' ')}
      >
        <Search className="h-4 w-4" strokeWidth={1.75} aria-hidden />
        <span className="hidden sm:inline">{t('search.placeholder')}</span>
        <span
          aria-hidden
          className="ml-1 hidden items-center gap-0.5 rounded-md border border-white/10 bg-white/5 px-1.5 py-0.5 font-mono text-[10px] text-fg/70 transition-colors group-hover:border-white/20 sm:inline-flex"
        >
          {isMac ? '⌘' : 'Ctrl'}
          <span>K</span>
        </span>
      </button>
      <CitySearchSheet open={open} onClose={() => setOpen(false)} />
    </>
  );
}
