import { fmtTemp, type HourlyPoint, type Units } from '@weatherlyx/shared';

import { cn } from '../cn';

import { WeatherIcon } from './WeatherIcon';

export interface HourlyStripProps {
  hours: HourlyPoint[];
  units: Units;
  locale: string;
  className?: string;
}

export function HourlyStrip({ hours, units, locale, className }: HourlyStripProps) {
  return (
    <div className={cn('flex gap-3 overflow-x-auto pb-2 snap-x', className)}>
      {hours.map((h, i) => {
        const date = new Date(h.time);
        const label = i === 0 ? '—' : new Intl.DateTimeFormat(locale, { hour: 'numeric' }).format(date);
        return (
          <div
            key={h.time}
            className="snap-start min-w-[64px] rounded-xl bg-white/6 backdrop-blur-glass border border-white/10 px-2 py-3 text-center"
          >
            <div className="text-xs opacity-70">{label}</div>
            <WeatherIcon code={h.condition} className="mx-auto my-1 h-6 w-6" strokeWidth={1.25} />
            <div className="text-sm font-medium tabular-nums">
              {fmtTemp(h.temperature, units, locale)}
            </div>
            {h.precipitationProbability != null && h.precipitationProbability > 10 ? (
              <div className="mt-0.5 text-[11px] text-sky-300 tabular-nums">
                {Math.round(h.precipitationProbability)}%
              </div>
            ) : null}
          </div>
        );
      })}
    </div>
  );
}
