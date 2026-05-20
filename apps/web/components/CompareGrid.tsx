'use client';

import { useWeather } from '@weatherlyx/api';
import { Button, MotionDiv, SectionHeader, Skeleton, Surface, WeatherIcon } from '@weatherlyx/ui';
import { Droplets, Star, X } from 'lucide-react';
import { useTranslations } from 'next-intl';

import { CitySearchTrigger } from '@/components/CitySearchTrigger';
import { useApi } from '@/lib/api-context';
import { useUi } from '@/lib/store';

/**
 * CompareGrid — side-by-side comparison of saved cities.
 *
 * Each tile loads its own weather query (TanStack Query caches them
 * independently).  Tiles are dismissible via the per-card X button.  When
 * the list is too short for a real comparison, we render an empty state
 * with a search trigger to add cities.
 */
export function CompareGrid() {
  const t = useTranslations();
  const favorites = useUi((s) => s.favorites);
  const removeFavorite = useUi((s) => s.removeFavorite);

  if (favorites.length < 2) {
    return (
      <Surface tier="2" radius="2xl" className="px-6 py-16 text-center">
        <div className="mx-auto grid h-14 w-14 place-items-center rounded-full bg-weather/15 text-weather">
          <Star className="h-7 w-7" strokeWidth={1.5} aria-hidden />
        </div>
        <h2 className="mt-4 font-display text-fluid-xl font-semibold tracking-tight-x">
          {t('compare.empty')}
        </h2>
        <div className="mt-6 flex justify-center">
          <CitySearchTrigger />
        </div>
      </Surface>
    );
  }

  return (
    <section className="space-y-3">
      <SectionHeader
        eyebrow={`${favorites.length} cities`}
        title="Compare"
        action={<CitySearchTrigger />}
      />
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {favorites.map((p, i) => (
          <MotionDiv
            key={p.id}
            initial={{ opacity: 0, y: 12, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            transition={{ duration: 0.42, delay: 0.04 * i, ease: [0.22, 1, 0.36, 1] }}
          >
            <CompareTile placeId={p.id} onRemove={() => removeFavorite(p.id)} />
          </MotionDiv>
        ))}
      </div>
    </section>
  );
}

function CompareTile({ placeId, onRemove }: { placeId: number; onRemove: () => void }) {
  const api = useApi();
  const wx = useWeather({ client: api, placeId });

  if (!wx.data) return <Skeleton className="aspect-[5/4] rounded-2xl" />;

  const today = wx.data.daily[0];
  const showRain = today?.precipitationProbability != null && today.precipitationProbability > 10;

  return (
    <Surface tier="2" radius="2xl" className="group relative overflow-hidden p-5 h-full">
      {/* Glow halo for the tile based on its own condition */}
      <div
        aria-hidden
        className="pointer-events-none absolute -right-12 -top-12 h-32 w-32 rounded-full bg-weather-glow opacity-25 blur-3xl"
      />

      <div className="relative flex items-start justify-between gap-2">
        <div className="min-w-0">
          <h3 className="truncate font-display text-fluid-lg font-semibold tracking-tight-x">
            {wx.data.place.name}
          </h3>
          <p className="truncate text-fluid-xs text-muted-fg">{wx.data.place.country}</p>
        </div>
        <Button
          variant="ghost"
          size="icon"
          onClick={onRemove}
          aria-label="Remove"
          className="h-8 w-8 opacity-0 transition-opacity duration-flow group-hover:opacity-100 focus-visible:opacity-100"
        >
          <X className="h-4 w-4" aria-hidden />
        </Button>
      </div>

      <div className="mt-5 flex items-end justify-between gap-3">
        <span className="font-display text-fluid-3xl tabular-nums leading-none tracking-tight-x">
          {Math.round(wx.data.current.temperature)}°
        </span>
        <WeatherIcon
          code={wx.data.current.condition}
          className="h-12 w-12 text-weather drop-shadow-[0_0_12px_hsl(var(--weather-glow)/0.5)]"
          strokeWidth={1.25}
        />
      </div>

      {today && (
        <div className="mt-4 flex items-center justify-between text-fluid-xs tabular-nums">
          <span className="text-muted-fg">
            {Math.round(today.temperatureMin)}° · {Math.round(today.temperatureMax)}°
          </span>
          {showRain && (
            <span className="inline-flex items-center gap-1 text-info">
              <Droplets className="h-3 w-3" aria-hidden />
              {Math.round(today.precipitationProbability ?? 0)}%
            </span>
          )}
        </div>
      )}
    </Surface>
  );
}
