'use client';

import 'maplibre-gl/dist/maplibre-gl.css';

import { SegmentedControl, Surface } from '@weatherlyx/ui';
import { useReducedMotion } from 'framer-motion';
import { Cloud, CloudRain, Pause, Play, Satellite, Sun, Wind } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import { useEffect, useMemo, useState } from 'react';
import Map, { NavigationControl, GeolocateControl, Layer, Source } from 'react-map-gl/maplibre';

const DEFAULT_VIEW = { longitude: 10.18, latitude: 36.8, zoom: 5 };
const FRAME_MS = 600;

const LAYER_OPTIONS = [
  { value: 'precipitation', i18nKey: 'radar.layers.precipitation' as const, Icon: CloudRain },
  { value: 'satellite',     i18nKey: 'radar.layers.satellite'     as const, Icon: Satellite },
  { value: 'clouds',        i18nKey: 'radar.layers.clouds'        as const, Icon: Cloud },
  { value: 'wind',          i18nKey: 'radar.layers.wind'          as const, Icon: Wind },
  { value: 'temperature',   i18nKey: 'radar.layers.temperature'   as const, Icon: Sun },
] as const;

type LayerId = (typeof LAYER_OPTIONS)[number]['value'];

/** Layers that carry a time dimension and play through the shared timeline. */
const ANIMATED_LAYERS = new Set<LayerId>(['precipitation', 'satellite']);

/**
 * Legend palettes.
 *
 * Each entry mirrors the *fixed scientific colour scale baked into the upstream
 * tiles* — RainViewer's "Universal Blue" radar ramp (scheme 2), its infrared
 * satellite ramp (scheme 0), and OpenWeatherMap's standard clouds/wind/temp
 * ramps. These are data-domain colours (like the rain-intensity hex in
 * MinutelyNowcastCard or the warm/cool tone in ClimateCard), deliberately *not*
 * theme tokens: a legend has to match the pixels actually painted on the map,
 * and our `--weather-accent` shifts with conditions. All surrounding chrome
 * stays on tokens. `stops` feed a CSS linear-gradient; `min`/`max`/`mid` are
 * i18n keys for the axis end labels.
 */
const LAYER_PALETTE: Record<
  LayerId,
  { stops: string[]; minKey: string; maxKey: string; midKey?: string }
> = {
  // light blue → blue → cyan → green → yellow → orange → red → violet
  precipitation: {
    stops: ['#63b3ff', '#2563eb', '#22d3ee', '#22c55e', '#eab308', '#f97316', '#ef4444', '#7c3aed'],
    minKey: 'radar.legend.light',
    maxKey: 'radar.legend.heavy',
  },
  // IR brightness temperature: warm low cloud (dark) → cold high tops (white)
  satellite: {
    stops: ['#1e293b', '#475569', '#94a3b8', '#e2e8f0', '#ffffff'],
    minKey: 'radar.legend.warm',
    maxKey: 'radar.legend.cold',
  },
  // sparse → overcast
  clouds: {
    stops: ['rgba(226,232,240,0)', 'rgba(226,232,240,0.55)', 'rgba(241,245,249,0.95)'],
    minKey: 'radar.legend.clear',
    maxKey: 'radar.legend.overcast',
  },
  // calm → gale (OWM wind ramp: pale teal → blue → purple)
  wind: {
    stops: ['#a7f3d0', '#38bdf8', '#6366f1', '#7c3aed'],
    minKey: 'radar.legend.calm',
    maxKey: 'radar.legend.strong',
  },
  // cold → hot (OWM temp ramp)
  temperature: {
    stops: ['#7c3aed', '#2563eb', '#22d3ee', '#22c55e', '#eab308', '#f97316', '#ef4444'],
    minKey: 'radar.legend.cold',
    maxKey: 'radar.legend.hot',
    midKey: 'radar.legend.mild',
  },
};

/** Forecast/nowcast accent — the indigo used for "future" frames across the app. */
const FORECAST_TONE = '#818cf8';

interface RadarFrame {
  time: number;
  path: string;
  forecast: boolean;
}

/**
 * RadarMap — interactive, animated weather radar.
 *
 * The precipitation and satellite layers each play back a timeline of
 * RainViewer frames (radar = past observations + short-range nowcast; satellite
 * = infrared observations). Each frame is its own raster layer kept at zero
 * opacity; the player reveals exactly one at a time via a paint-opacity
 * crossfade, so frames are fetched once and animation never re-downloads or
 * flickers. Both share the identical timeline/scrubber/playback — only the
 * driving frame set changes with the active layer. The OWM layers
 * (clouds/wind/temp) have no time dimension, so they render as a single static
 * overlay and the timeline hides.
 *
 * Chrome:
 *   - Top-center: layer picker (keyboard-accessible SegmentedControl).
 *   - Top-right: native MapLibre nav + geolocate.
 *   - Bottom-center: timeline (play/pause + scrubber + live/forecast badge +
 *     absolute & relative frame clock) — animated layers only.
 *   - Bottom-left: colour legend for the active layer + opacity slider.
 */
export function RadarMap() {
  const t = useTranslations();
  const locale = useLocale();
  const reduceMotion = useReducedMotion() ?? false;
  const [layer, setLayer] = useState<LayerId>('precipitation');
  const [opacity, setOpacity] = useState(0.65);
  const [frames, setFrames] = useState<RadarFrame[]>([]);
  const [satFrames, setSatFrames] = useState<RadarFrame[]>([]);
  const [idx, setIdx] = useState(0);
  const [playing, setPlaying] = useState(true);
  const styleUrl =
    process.env.NEXT_PUBLIC_MAP_STYLE_URL ?? 'https://demotiles.maplibre.org/style.json';

  // Pull both frame timelines (radar + satellite) once on mount.
  useEffect(() => {
    let alive = true;
    fetch('/api/radar/frames')
      .then((r) => (r.ok ? r.json() : { frames: [], satellite: [] }))
      .then((d: { frames?: RadarFrame[]; satellite?: RadarFrame[] }) => {
        if (!alive) return;
        const f = d.frames ?? [];
        setFrames(f);
        setSatFrames(d.satellite ?? []);
        // Start on the most recent observation (last non-forecast frame).
        setIdx(lastPastIndex(f));
      })
      .catch(() => {/* radar stays static if the index is unavailable */});
    return () => {
      alive = false;
    };
  }, []);

  // The frame set driving the timeline depends on the active layer; satellite
  // and precipitation reuse the very same playback machinery below.
  const activeFrames = useMemo(
    () => (layer === 'satellite' ? satFrames : frames),
    [layer, satFrames, frames],
  );
  const animated = ANIMATED_LAYERS.has(layer) && activeFrames.length > 1;

  // Localised HH:mm formatter for the absolute frame clock — mirrors the
  // Intl.DateTimeFormat pattern used elsewhere (HomeDashboard, SunMoonSection).
  const timeFmt = useMemo(
    () => new Intl.DateTimeFormat(locale, { hour: '2-digit', minute: '2-digit' }),
    [locale],
  );

  /** Switch layers, re-seating the playhead on the new layer's latest frame so
   *  an animated layer always opens on "now" rather than a stale index. */
  const changeLayer = (next: LayerId) => {
    setLayer(next);
    const nextFrames = next === 'satellite' ? satFrames : frames;
    if (ANIMATED_LAYERS.has(next)) {
      setIdx(lastPastIndex(nextFrames));
      setPlaying(true);
    }
  };

  // Playback ticker — shared by every animated layer. Honour reduced-motion:
  // we never auto-advance frames when the user has asked for less motion (they
  // can still scrub manually).
  useEffect(() => {
    if (!animated || !playing || reduceMotion) return;
    const id = setInterval(() => setIdx((i) => (i + 1) % activeFrames.length), FRAME_MS);
    return () => clearInterval(id);
  }, [animated, playing, reduceMotion, activeFrames.length]);

  // Keep idx in range if the active frame set shrank (e.g. layer switch before
  // the new set's length was reflected in a clamped playhead).
  const safeIdx = activeFrames.length > 0 ? Math.min(idx, activeFrames.length - 1) : 0;
  const current = activeFrames[safeIdx];
  const palette = LAYER_PALETTE[layer];

  return (
    <div className="relative h-full w-full">
      <Map initialViewState={DEFAULT_VIEW} mapStyle={styleUrl} attributionControl>
        <NavigationControl position="top-right" />
        <GeolocateControl position="top-right" />

        {animated ? (
          // One raster layer per frame; only the active one is opaque. Source
          // ids are namespaced by layer so radar and satellite tile sets never
          // collide when toggling between the two animated layers.
          activeFrames.map((f, i) => (
            <Source
              key={`${layer}-${f.path}`}
              id={`wxlyx-${layer}-${i}`}
              type="raster"
              tiles={[`/api/tiles/${layer}/{z}/{x}/{y}?path=${encodeURIComponent(f.path)}`]}
              tileSize={256}
            >
              <Layer
                id={`wxlyx-${layer}-${i}-l`}
                type="raster"
                paint={{ 'raster-opacity': i === safeIdx ? opacity : 0 }}
              />
            </Source>
          ))
        ) : (
          <Source
            id={`wxlyx-${layer}`}
            type="raster"
            tiles={[`/api/tiles/${layer}/{z}/{x}/{y}`]}
            tileSize={256}
          >
            <Layer id={`wxlyx-${layer}-l`} type="raster" paint={{ 'raster-opacity': opacity }} />
          </Source>
        )}
      </Map>

      {/* Top-center: layer picker */}
      <div className="pointer-events-none absolute inset-x-0 top-4 z-10 flex justify-center">
        <div className="pointer-events-auto">
          <SegmentedControl
            ariaLabel={t('nav.radar')}
            value={layer}
            onChange={(v) => changeLayer(v as LayerId)}
            size="md"
            options={LAYER_OPTIONS.map(({ value, i18nKey, Icon }) => ({
              value,
              label: <span className="hidden sm:inline">{t(i18nKey)}</span>,
              icon: <Icon className="h-4 w-4" aria-hidden strokeWidth={1.75} />,
            }))}
          />
        </div>
      </div>

      {/* Bottom-center: animation timeline (animated layers only) */}
      {animated && current && (
        <div className="pointer-events-auto absolute inset-x-0 bottom-6 z-10 flex justify-center px-4 sm:bottom-8">
          <Surface tier="3" radius="xl" className="flex w-full max-w-md flex-col gap-1.5 px-3 py-2">
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => setPlaying((p) => !p)}
                aria-label={playing ? t('radar.pause') : t('radar.play')}
                className="grid h-9 w-9 shrink-0 place-items-center rounded-full text-weather hover:bg-white/10"
              >
                {playing ? <Pause className="h-5 w-5" /> : <Play className="h-5 w-5" />}
              </button>
              <input
                type="range"
                min={0}
                max={activeFrames.length - 1}
                step={1}
                value={safeIdx}
                onChange={(e) => {
                  setPlaying(false);
                  setIdx(Number(e.target.value));
                }}
                aria-label={t('radar.timeline')}
                className="h-1 flex-1 cursor-pointer appearance-none rounded-pill bg-white/10 accent-weather"
              />
              <span
                className="w-14 shrink-0 text-right text-fluid-xs font-semibold tabular-nums"
                style={current.forecast ? { color: FORECAST_TONE } : undefined}
              >
                {frameLabel(current.time, t)}
              </span>
            </div>
            {/* live ↔ forecast indicator + absolute clock */}
            <div className="flex items-center justify-between px-1 text-fluid-xs text-muted-fg">
              <span className="inline-flex items-center gap-1.5">
                <span
                  aria-hidden
                  className={[
                    'h-1.5 w-1.5 rounded-full',
                    current.forecast || reduceMotion ? '' : 'animate-pulse',
                  ].join(' ')}
                  style={{ backgroundColor: current.forecast ? FORECAST_TONE : 'hsl(var(--success))' }}
                />
                <span
                  className="font-semibold uppercase tracking-[0.12em]"
                  style={current.forecast ? { color: FORECAST_TONE } : undefined}
                >
                  {current.forecast ? t('radar.forecast') : t('radar.live')}
                </span>
              </span>
              <span className="tabular-nums">{timeFmt.format(current.time * 1000)}</span>
            </div>
          </Surface>
        </div>
      )}

      {/* Bottom-left: legend + opacity slider */}
      <div className="pointer-events-auto absolute bottom-6 left-4 z-10 hidden sm:flex sm:bottom-8">
        <Surface tier="3" radius="xl" className="flex flex-col gap-2.5 px-4 py-3">
          {/* Colour legend for the active layer */}
          <div className="flex flex-col gap-1">
            <span className="text-fluid-xs font-semibold uppercase tracking-[0.16em] text-muted-fg">
              {t('radar.legend.title')}
            </span>
            <div
              className="h-2 w-40 rounded-pill ring-1 ring-inset ring-white/15"
              style={{ backgroundImage: `linear-gradient(to right, ${palette.stops.join(', ')})` }}
              role="img"
              aria-label={`${t(`radar.layers.${layer}`)}: ${t(palette.minKey)} – ${t(palette.maxKey)}`}
            />
            <div className="flex w-40 items-center justify-between text-fluid-xs text-muted-fg">
              <span>{t(palette.minKey)}</span>
              {palette.midKey ? <span>{t(palette.midKey)}</span> : null}
              <span>{t(palette.maxKey)}</span>
            </div>
          </div>

          {/* Opacity */}
          <div className="flex items-center gap-3">
            <span className="text-fluid-2xs font-semibold uppercase tracking-[0.16em] text-muted-fg">
              {t('radar.opacity')}
            </span>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={opacity}
              onChange={(e) => setOpacity(Number(e.target.value))}
              aria-label={t('radar.opacity')}
              className="h-1 w-28 cursor-pointer appearance-none rounded-pill bg-white/10 accent-weather"
            />
            <span className="w-9 text-right text-fluid-2xs tabular-nums text-fg/80">
              {Math.round(opacity * 100)}%
            </span>
          </div>
        </Surface>
      </div>
    </div>
  );
}

/** Index of the most recent observation (last non-forecast frame) in a frame
 *  set, or 0 when there are none. Used to open animated layers on "now". */
function lastPastIndex(frames: RadarFrame[]): number {
  return frames.reduce((acc, fr, i) => (fr.forecast ? acc : i), 0);
}

/** Relative-time label for a frame, e.g. "−40m", "now", "+30m". */
function frameLabel(unixSeconds: number, t: ReturnType<typeof useTranslations>): string {
  const deltaMin = Math.round((unixSeconds * 1000 - Date.now()) / 60000);
  if (deltaMin === 0) return t('radar.now');
  if (deltaMin > 0) return `+${deltaMin}m`;
  return `−${Math.abs(deltaMin)}m`;
}
