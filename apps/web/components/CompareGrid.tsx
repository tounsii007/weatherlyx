'use client';

import { useWeather } from '@weatherlyx/api';
import { GlassCard, WeatherIcon } from '@weatherlyx/ui';
import { useTranslations } from 'next-intl';

import { useApi } from '@/lib/api-context';
import { useUi } from '@/lib/store';

/**
 * Side-by-side comparison of saved cities. Each tile loads its own weather query
 * (the @weatherlyx/api hook handles caching). Tiles are dismissible and persist
 * via the shared Zustand store.
 */
export function CompareGrid() {
  const t = useTranslations();
  const favorites = useUi((s) => s.favorites);
  const removeFavorite = useUi((s) => s.removeFavorite);

  if (favorites.length < 2) {
    return (
      <div className="text-center py-20 opacity-70">
        <p className="text-sm">{t('compare.empty')}</p>
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
      {favorites.map((p) => (
        <CompareTile key={p.id} placeId={p.id} onRemove={() => removeFavorite(p.id)} />
      ))}
    </div>
  );
}

function CompareTile({ placeId, onRemove }: { placeId: number; onRemove: () => void }) {
  const api = useApi();
  const wx = useWeather({ client: api, placeId });

  if (!wx.data) return <GlassCard size="sm" className="aspect-[3/4]"><div /></GlassCard>;

  return (
    <GlassCard size="md" tone={wx.data.current.isDay ? 'warm' : 'cool'}>
      <div className="flex items-start justify-between">
        <div>
          <h3 className="font-medium leading-tight">{wx.data.place.name}</h3>
          <p className="text-xs opacity-60">{wx.data.place.country}</p>
        </div>
        <button
          type="button"
          onClick={onRemove}
          aria-label="Remove"
          className="text-xs opacity-50 hover:opacity-100"
        >
          ×
        </button>
      </div>
      <div className="mt-4 flex items-end gap-3">
        <span className="text-5xl tabular-nums leading-none">
          {Math.round(wx.data.current.temperature)}°
        </span>
        <WeatherIcon code={wx.data.current.condition} className="h-9 w-9 opacity-90 mb-1.5" strokeWidth={1.25} />
      </div>
      {wx.data.daily[0] ? (
        <p className="mt-3 text-xs opacity-70 tabular-nums">
          {Math.round(wx.data.daily[0].temperatureMin)}° / {Math.round(wx.data.daily[0].temperatureMax)}°
          {wx.data.daily[0].precipitationProbability && wx.data.daily[0].precipitationProbability > 10
            ? ` · ${wx.data.daily[0].precipitationProbability}%` : ''}
        </p>
      ) : null}
    </GlassCard>
  );
}
