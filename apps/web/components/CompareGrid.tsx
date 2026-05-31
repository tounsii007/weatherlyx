'use client';

import { useWeather } from '@weatherlyx/api';
import { fmtWind } from '@weatherlyx/shared';
import { Button, EmptyState, MotionDiv, SectionHeader, Skeleton, Surface, WeatherIcon } from '@weatherlyx/ui';
import { useReducedMotion } from 'framer-motion';
import { AlertTriangle, Droplets, Star, Wind, X } from 'lucide-react';
import { useTranslations } from 'next-intl';

import { CitySearchTrigger } from '@/components/CitySearchTrigger';
import { useApi } from '@/lib/api-context';
import { useUi } from '@/lib/store';

/** Soft settle spring shared across the Aurora Deep card group — governs each
 *  Compare tile's hover lift. */
const springSoft = { type: 'spring', stiffness: 320, damping: 26, mass: 0.7 } as const;
/** Cap the staggered reveal so a long favourites list still assembles quickly. */
const STAGGER_STEP = 0.04;
const STAGGER_MAX = 0.24;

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
  const reduce = useReducedMotion() ?? false;
  const favorites = useUi((s) => s.favorites);
  const removeFavorite = useUi((s) => s.removeFavorite);

  if (favorites.length < 2) {
    return (
      <EmptyState
        icon={<Star className="h-7 w-7" strokeWidth={1.5} aria-hidden />}
        title={t('compare.empty')}
        description="Add at least two places to see them side by side. Use search or the ⌘K shortcut."
        action={<CitySearchTrigger />}
      />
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
            initial={reduce ? false : { opacity: 0, y: 12, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            transition={
              reduce
                ? { duration: 0 }
                : {
                    duration: 0.42,
                    delay: Math.min(STAGGER_STEP * i, STAGGER_MAX),
                    ease: [0.22, 1, 0.36, 1],
                  }
            }
            {...(reduce ? {} : { whileHover: { y: -4, scale: 1.012, transition: springSoft } })}
            className="h-full will-change-transform"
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
  const units = useUi((s) => s.units);
  const wx = useWeather({ client: api, placeId });

  if (!wx.data) return <Skeleton className="aspect-[5/4] rounded-2xl" />;

  const today = wx.data.daily[0];
  const showRain = today?.precipitationProbability != null && today.precipitationProbability > 10;
  // Severity surface: any active "moderate or worse" alert lights up a red
  // pill so a quick scan of the grid reveals problem cities first.
  const activeAlert = wx.data.alerts.find(
    (a) => a.severity === 'severe' || a.severity === 'extreme' || a.severity === 'moderate',
  );
  const aqi = wx.data.airQuality?.aqi;
  const aqiCategory = wx.data.airQuality?.category;

  return (
    <Surface
      tier="2"
      radius="2xl"
      className="group relative h-full overflow-hidden p-5 transition-shadow duration-flow ease-standard hover:shadow-glass"
    >
      {/* Glow halo for the tile based on its own condition. Brightens slightly
          as the tile lifts on hover for a touch more depth. */}
      <div
        aria-hidden
        className="pointer-events-none absolute -right-12 -top-12 h-32 w-32 rounded-full bg-weather-glow opacity-25 blur-3xl transition-opacity duration-flow ease-standard group-hover:opacity-40"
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

      {/* Secondary stat row — surfaces wind + humidity so side-by-side
          comparison shows more than just "how hot is it." */}
      <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-white/6 pt-3 text-[11px] tabular-nums text-muted-fg">
        {wx.data.current.windSpeed != null && (
          <span className="inline-flex items-center gap-1">
            <Wind className="h-3 w-3" aria-hidden />
            {fmtWind(wx.data.current.windSpeed, units, wx.data.locale)}
          </span>
        )}
        <span className="inline-flex items-center gap-1">
          <Droplets className="h-3 w-3" aria-hidden />
          {Math.round(wx.data.current.humidity)}%
        </span>
        {aqi != null && (
          <span
            className={[
              'ml-auto inline-flex items-center gap-1 rounded-pill px-1.5 py-0.5 text-[10px]',
              aqiTileChrome(aqiCategory),
            ].join(' ')}
            title={`AQI ${Math.round(aqi)} (${aqiCategory})`}
          >
            AQI {Math.round(aqi)}
          </span>
        )}
      </div>

      {activeAlert && (
        <div
          className={[
            'mt-2 flex items-center gap-1.5 rounded-lg px-2 py-1 text-[11px] leading-tight',
            activeAlert.severity === 'extreme' || activeAlert.severity === 'severe'
              ? 'bg-danger/15 text-danger'
              : 'bg-warning/15 text-warning',
          ].join(' ')}
        >
          <AlertTriangle className="h-3 w-3 shrink-0" aria-hidden />
          <span className="truncate">{activeAlert.headline}</span>
        </div>
      )}
    </Surface>
  );
}

/** Pill chrome for the AQI badge in compare tiles — green/blue/amber/red. */
function aqiTileChrome(category: string | undefined): string {
  switch (category) {
    case 'good':            return 'bg-success/15 text-success';
    case 'moderate':        return 'bg-info/15 text-info';
    case 'unhealthy-sg':    return 'bg-warning/15 text-warning';
    case 'unhealthy':
    case 'very-unhealthy':
    case 'hazardous':       return 'bg-danger/15 text-danger';
    default:                return 'bg-white/6 text-muted-fg';
  }
}
