'use client';

import 'maplibre-gl/dist/maplibre-gl.css';

import { SegmentedControl, Surface } from '@weatherlyx/ui';
import { Cloud, CloudRain, Pause, Play, Sun, Wind } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useEffect, useState } from 'react';
import Map, { NavigationControl, GeolocateControl, Layer, Source } from 'react-map-gl/maplibre';

const DEFAULT_VIEW = { longitude: 10.18, latitude: 36.8, zoom: 5 };
const FRAME_MS = 600;

const LAYER_OPTIONS = [
  { value: 'precipitation', i18nKey: 'radar.layers.precipitation' as const, Icon: CloudRain },
  { value: 'clouds',        i18nKey: 'radar.layers.clouds'        as const, Icon: Cloud },
  { value: 'wind',          i18nKey: 'radar.layers.wind'          as const, Icon: Wind },
  { value: 'temperature',   i18nKey: 'radar.layers.temperature'   as const, Icon: Sun },
] as const;

type LayerId = (typeof LAYER_OPTIONS)[number]['value'];

interface RadarFrame {
  time: number;
  path: string;
  forecast: boolean;
}

/**
 * RadarMap — interactive, animated weather radar.
 *
 * The precipitation layer plays back a timeline of RainViewer frames (past
 * observations + short-range nowcast). Each frame is its own raster layer kept
 * at zero opacity; the player reveals exactly one at a time via a paint-opacity
 * crossfade, so frames are fetched once and animation never re-downloads or
 * flickers. The OWM layers (clouds/wind/temp) have no time dimension, so they
 * render as a single static overlay and the timeline hides.
 *
 * Chrome:
 *   - Top-center: layer picker (keyboard-accessible SegmentedControl).
 *   - Top-right: native MapLibre nav + geolocate.
 *   - Bottom-center: timeline (play/pause + scrubber + frame clock) — radar only.
 *   - Bottom-left: opacity slider.
 */
export function RadarMap() {
  const t = useTranslations();
  const [layer, setLayer] = useState<LayerId>('precipitation');
  const [opacity, setOpacity] = useState(0.65);
  const [frames, setFrames] = useState<RadarFrame[]>([]);
  const [idx, setIdx] = useState(0);
  const [playing, setPlaying] = useState(true);
  const styleUrl =
    process.env.NEXT_PUBLIC_MAP_STYLE_URL ?? 'https://demotiles.maplibre.org/style.json';

  // Pull the frame index once on mount.
  useEffect(() => {
    let alive = true;
    fetch('/api/radar/frames')
      .then((r) => (r.ok ? r.json() : { frames: [] }))
      .then((d: { frames?: RadarFrame[] }) => {
        if (!alive) return;
        const f = d.frames ?? [];
        setFrames(f);
        // Start on the most recent observation (last non-forecast frame).
        const lastPast = f.reduce((acc, fr, i) => (fr.forecast ? acc : i), 0);
        setIdx(lastPast);
      })
      .catch(() => {/* radar stays static if the index is unavailable */});
    return () => {
      alive = false;
    };
  }, []);

  const animated = layer === 'precipitation' && frames.length > 1;

  // Playback ticker.
  useEffect(() => {
    if (!animated || !playing) return;
    const id = setInterval(() => setIdx((i) => (i + 1) % frames.length), FRAME_MS);
    return () => clearInterval(id);
  }, [animated, playing, frames.length]);

  const current = frames[idx];

  return (
    <div className="relative h-full w-full">
      <Map initialViewState={DEFAULT_VIEW} mapStyle={styleUrl} attributionControl>
        <NavigationControl position="top-right" />
        <GeolocateControl position="top-right" />

        {animated ? (
          // One raster layer per frame; only the active one is opaque.
          frames.map((f, i) => (
            <Source
              key={f.path}
              id={`wxlyx-radar-${i}`}
              type="raster"
              tiles={[`/api/tiles/precipitation/{z}/{x}/{y}?path=${encodeURIComponent(f.path)}`]}
              tileSize={256}
            >
              <Layer
                id={`wxlyx-radar-${i}-l`}
                type="raster"
                paint={{ 'raster-opacity': i === idx ? opacity : 0 }}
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
            onChange={(v) => setLayer(v as LayerId)}
            size="md"
            options={LAYER_OPTIONS.map(({ value, i18nKey, Icon }) => ({
              value,
              label: <span className="hidden sm:inline">{t(i18nKey)}</span>,
              icon: <Icon className="h-4 w-4" aria-hidden strokeWidth={1.75} />,
            }))}
          />
        </div>
      </div>

      {/* Bottom-center: animation timeline (radar only) */}
      {animated && current && (
        <div className="pointer-events-auto absolute inset-x-0 bottom-6 z-10 flex justify-center px-4 sm:bottom-8">
          <Surface tier="3" radius="xl" className="flex w-full max-w-md items-center gap-3 px-3 py-2">
            <button
              type="button"
              onClick={() => setPlaying((p) => !p)}
              aria-label={playing ? 'Pause' : 'Play'}
              className="grid h-9 w-9 shrink-0 place-items-center rounded-full text-weather hover:bg-white/10"
            >
              {playing ? <Pause className="h-5 w-5" /> : <Play className="h-5 w-5" />}
            </button>
            <input
              type="range"
              min={0}
              max={frames.length - 1}
              step={1}
              value={idx}
              onChange={(e) => {
                setPlaying(false);
                setIdx(Number(e.target.value));
              }}
              aria-label="Radar timeline"
              className="h-1 flex-1 cursor-pointer appearance-none rounded-pill bg-white/10 accent-weather"
            />
            <span
              className={[
                'w-14 shrink-0 text-right text-fluid-xs font-semibold tabular-nums',
                current.forecast ? 'text-[#818cf8]' : 'text-fg',
              ].join(' ')}
            >
              {frameLabel(current.time)}
            </span>
          </Surface>
        </div>
      )}

      {/* Bottom-left: opacity slider */}
      <div className="pointer-events-auto absolute bottom-6 left-4 z-10 hidden sm:flex sm:bottom-8">
        <Surface tier="3" radius="xl" className="flex items-center gap-3 px-4 py-2.5">
          <span className="text-fluid-xs font-semibold uppercase tracking-[0.16em] text-muted-fg">
            Opacity
          </span>
          <input
            type="range"
            min={0}
            max={1}
            step={0.05}
            value={opacity}
            onChange={(e) => setOpacity(Number(e.target.value))}
            aria-label="Layer opacity"
            className="h-1 w-32 cursor-pointer appearance-none rounded-pill bg-white/10 accent-weather"
          />
          <span className="w-9 text-right text-fluid-xs tabular-nums text-fg/80">
            {Math.round(opacity * 100)}%
          </span>
        </Surface>
      </div>
    </div>
  );
}

/** Relative-time label for a frame, e.g. "−40m", "now", "+30m". */
function frameLabel(unixSeconds: number): string {
  const deltaMin = Math.round((unixSeconds * 1000 - Date.now()) / 60000);
  if (deltaMin === 0) return 'now';
  if (deltaMin > 0) return `+${deltaMin}m`;
  return `−${Math.abs(deltaMin)}m`;
}
