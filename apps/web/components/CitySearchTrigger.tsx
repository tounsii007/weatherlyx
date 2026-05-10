'use client';

import { Search } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';

import { CitySearchSheet } from './CitySearchSheet';

export function CitySearchTrigger() {
  const t = useTranslations();
  const [open, setOpen] = useState(false);

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="flex items-center gap-2 rounded-full border border-white/10 bg-white/5 px-4 py-2 text-sm backdrop-blur-glass hover:bg-white/8 transition"
      >
        <Search className="h-4 w-4 opacity-80" strokeWidth={1.75} />
        <span className="opacity-80">{t('search.placeholder')}</span>
      </button>
      {open ? <CitySearchSheet onClose={() => setOpen(false)} /> : null}
    </>
  );
}
