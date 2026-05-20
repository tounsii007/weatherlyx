'use client';

import 'maplibre-gl/dist/maplibre-gl.css';

import { SegmentedControl, Surface } from '@weatherlyx/ui';
import { Cloud, CloudRain, Sun, Wind } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import Map, { NavigationControl, GeolocateControl, Layer, Source } from 'react-map-gl/maplibre';

const DEFAULT_VIEW = { longitude: 10.18, latitude: 36.8, zoom: 5 };

const LAYER_OPTIONS = [
  { value: 'precipitation', i18nKey: 'radar.layers.precipitation' as const, Icon: CloudRain },
  { value: 'clouds',        i18nKey: 'radar.layers.clouds'        as const, Icon: Cloud },
  { value: 'wind',          i18nKey: 'radar.layers.wind'          as const, Icon: Wind },
  { value: 'temperature',   i18nKey: 'radar.layers.temperature'   as const, Icon: Sun },
] as const;

type LayerId = (typeof LAYER_OPTIONS)[number]['value'];

/**
 * RadarMap — interactive weather radar.
 *
 * MapLibre-GL canvas with a single raster overlay sourced from
 * `/api/tiles/<layer>/{z}/{x}/{y}.webp` (signed by backend, R2-cached).
 *
 * Chrome:
 *   - Top-center: SegmentedControl picks the active layer with icon + label.
 *     Pure-keyboard accessible (ArrowLeft/Right + Home/End).
 *   - Top-right: native MapLibre nav + geolocate.
 *   - Bottom-left: opacity slider so users can fade the overlay against the
 *     basemap (default 65%).
 */
export function RadarMap() {
  const t = useTranslations();
  const [layer, setLayer] = useState<LayerId>('precipitation');
  const [opacity, setOpacity] = useState(0.65);
  const styleUrl =
    process.env.NEXT_PUBLIC_MAP_STYLE_URL ?? 'https://demotiles.maplibre.org/style.json';

  return (
    <div className="relative h-full w-full">
      <Map initialViewState={DEFAULT_VIEW} mapStyle={styleUrl} attributionControl>
        <NavigationControl position="top-right" />
        <GeolocateControl position="top-right" />

        <Source
          id={`wxlyx-${layer}`}
          type="raster"
          tiles={[`/api/tiles/${layer}/{z}/{x}/{y}.webp`]}
          tileSize={256}
        >
          <Layer id={`wxlyx-${layer}-l`} type="raster" paint={{ 'raster-opacity': opacity }} />
        </Source>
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

      {/* Bottom-left: opacity slider */}
      <div className="pointer-events-auto absolute bottom-6 left-4 z-10 sm:bottom-8">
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
