'use client';

import { useAiSummary } from '@weatherlyx/api';
import { GlassCard } from '@weatherlyx/ui';
import { Sparkles, RotateCw } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useEffect } from 'react';

import { useApi } from '@/lib/api-context';

export function AiSummaryCard({ placeId, locale }: { placeId: number; locale: string }) {
  const t = useTranslations();
  const api = useApi();
  const m = useAiSummary(api);

  useEffect(() => {
    if (placeId > 0) m.mutate({ placeId, locale });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [placeId, locale]);

  return (
    <GlassCard size="md" tone="cool">
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-2 text-sm uppercase tracking-widest opacity-80">
          <Sparkles className="h-4 w-4" />
          {t('ai.summary.title')}
        </div>
        <button
          type="button"
          onClick={() => placeId > 0 && m.mutate({ placeId, locale })}
          aria-label={t('ai.summary.regenerate')}
          className="rounded-full p-2 hover:bg-white/5"
        >
          <RotateCw className="h-4 w-4 opacity-80" />
        </button>
      </div>
      <p className="mt-2 text-sm leading-relaxed">
        {m.isPending ? t('ai.summary.loading') : (m.data?.text || '—')}
      </p>
    </GlassCard>
  );
}
