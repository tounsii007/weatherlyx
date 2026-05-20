'use client';

import { Wind } from 'lucide-react';

import { cn } from '../cn';
import { MotionDiv } from '../motion';

import { Surface } from './Surface';

export interface AirQualityCardProps {
  /** EU AQI 1..5 OR US AQI 0..500 — we accept any integer >= 0 and map to bands.
   *  Most weather APIs return one of these scales; the caller picks. */
  aqi: number;
  /** Pre-formatted dominant pollutant string, e.g. "PM2.5" */
  pollutant?: string;
  /** Label shown above the band name */
  label: string;
  className?: string;
}

interface Band { name: string; tint: string; text: string }

// Bands derived from the European Environment Agency's 1..5 scheme and the
// US EPA's 0..500 scheme.  We bucket on the magnitude so either input works.
function bandFor(aqi: number): Band {
  if (aqi <= 1 || aqi <= 50)  return { name: 'Good',      tint: 'from-success to-success/40',   text: 'text-success' };
  if (aqi <= 2 || aqi <= 100) return { name: 'Fair',      tint: 'from-info to-info/40',          text: 'text-info' };
  if (aqi <= 3 || aqi <= 150) return { name: 'Moderate',  tint: 'from-warning to-warning/40',    text: 'text-warning' };
  if (aqi <= 4 || aqi <= 200) return { name: 'Poor',      tint: 'from-danger to-danger/40',      text: 'text-danger' };
  if (aqi <= 5 || aqi <= 300) return { name: 'Very poor', tint: 'from-danger to-danger',         text: 'text-danger' };
  return                          { name: 'Hazardous', tint: 'from-fg to-danger',             text: 'text-danger' };
}

// Normalise AQI to a 0..1 fill ratio.  Two scales: if the value looks like
// the 1..5 EU index, divide by 5; otherwise treat as 0..500 US AQI.
function fillFor(aqi: number): number {
  if (aqi <= 5) return Math.min(1, aqi / 5);
  return Math.min(1, aqi / 500);
}

/**
 * AirQualityCard — semantic AQI display with a gradient fill bar.
 *
 * Two layouts depending on input scale:
 *   - EU 1..5: shows the integer index ("3 of 5") + band name
 *   - US 0..500: shows the value with a "AQI" suffix + band name
 *
 * The bar fill colour shifts through the band gradient as the value rises,
 * so users get a tactile sense for severity without reading the number.
 */
export function AirQualityCard({
  aqi, pollutant, label, className,
}: AirQualityCardProps) {
  const band = bandFor(aqi);
  const fill = fillFor(aqi);
  const isEuScale = aqi <= 5;

  return (
    <Surface tier="2" radius="2xl" className={cn('relative overflow-hidden p-4', className)}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="text-[11px] font-semibold uppercase tracking-[0.16em] text-muted-fg">
            {label}
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="font-display text-fluid-2xl tabular-nums tracking-tight-x leading-none text-fg">
              {Math.round(aqi)}
            </span>
            <span className="text-fluid-xs text-muted-fg">
              {isEuScale ? '/ 5' : 'AQI'}
            </span>
          </div>
          <div className={cn('mt-1 text-fluid-sm font-medium', band.text)}>
            {band.name}
          </div>
          {pollutant && (
            <div className="mt-0.5 text-fluid-xs text-muted-fg">
              Dominant: <span className="font-medium text-fg/80">{pollutant}</span>
            </div>
          )}
        </div>
        <div className={cn('grid h-9 w-9 place-items-center rounded-full bg-white/5', band.text)}>
          <Wind className="h-4 w-4" aria-hidden />
        </div>
      </div>

      {/* Gradient fill bar */}
      <div className="mt-4 h-1.5 overflow-hidden rounded-pill bg-white/6">
        <MotionDiv
          initial={{ width: 0 }}
          animate={{ width: `${fill * 100}%` }}
          transition={{ duration: 0.7, ease: [0.22, 1, 0.36, 1] }}
          className={cn('h-full rounded-pill bg-gradient-to-r', band.tint)}
        />
      </div>
    </Surface>
  );
}
