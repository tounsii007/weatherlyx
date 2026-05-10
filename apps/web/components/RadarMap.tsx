'use client';

import 'maplibre-gl/dist/maplibre-gl.css';
import Map, { NavigationControl, GeolocateControl, Layer, Source } from 'react-map-gl/maplibre';
import { useState } from 'react';
import { useTranslations } from 'next-intl';

const DEFAULT_VIEW = { longitude: 10.18, latitude: 36.8, zoom: 5 };

const layerOptions = [
  { id: 'precipitation', label: 'Precipitation' },
  { id: 'clouds',        label: 'Clouds' },
  { id: 'wind',          label: 'Wind' },
  { id: 'temperature',   label: 'Temperature' },
] as const;

type LayerId = (typeof layerOptions)[number]['id'];

export function RadarMap() {
  const t = useTranslations();
  const [layer, setLayer] = useState<LayerId>('precipitation');
  const styleUrl = process.env.NEXT_PUBLIC_MAP_STYLE_URL ?? 'https://demotiles.maplibre.org/style.json';

  return (
    <div className="relative h-full w-full">
      <Map
        initialViewState={DEFAULT_VIEW}
        mapStyle={styleUrl}
        attributionControl={true}
      >
        <NavigationControl position="top-right" />
        <GeolocateControl position="top-right" />

        <Source
          id={`wxlyx-${layer}`}
          type="raster"
          tiles={[`/api/tiles/${layer}/{z}/{x}/{y}.webp`]}
          tileSize={256}
        >
          <Layer id={`wxlyx-${layer}-l`} type="raster" paint={{ 'raster-opacity': 0.65 }} />
        </Source>
      </Map>

      <div className="pointer-events-auto absolute left-1/2 top-4 -translate-x-1/2 rounded-full border border-white/10 bg-card/80 px-1 py-1 backdrop-blur-glass">
        {layerOptions.map((o) => (
          <button
            key={o.id}
            onClick={() => setLayer(o.id)}
            className={`rounded-full px-3 py-1.5 text-xs ${layer === o.id ? 'bg-white/15' : 'opacity-70 hover:opacity-100'}`}
          >
            {t(`nav.${o.id === 'precipitation' ? 'radar' : 'radar'}` as never) /* placeholder; replace with proper keys */ || o.label}
          </button>
        ))}
      </div>
    </div>
  );
}
