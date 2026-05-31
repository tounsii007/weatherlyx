import { fmtTemp, type DailyPoint, type Units } from '@weatherlyx/shared';

import { cn } from '../cn';

import { WeatherIcon } from './WeatherIcon';

export interface DailyGridProps {
  days: DailyPoint[];
  units: Units;
  locale: string;
  className?: string;
}

export function DailyGrid({ days, units, locale, className }: DailyGridProps) {
  if (days.length === 0) return null;
  // overall min/max for normalized temperature bar
  const min = Math.min(...days.map((d) => d.temperatureMin));
  const max = Math.max(...days.map((d) => d.temperatureMax));
  const range = Math.max(1, max - min);

  return (
    <div className={cn('flex flex-col divide-y divide-white/8 rounded-2xl bg-white/5 backdrop-blur-glass border border-white/10', className)}>
      {days.map((d, i) => {
        const date = new Date(d.date);
        const label = i === 0
          ? '—'
          : new Intl.DateTimeFormat(locale, { weekday: 'short' }).format(date);
        const left  = ((d.temperatureMin - min) / range) * 100;
        const width = ((d.temperatureMax - d.temperatureMin) / range) * 100;

        return (
          <div key={d.date} className="grid grid-cols-[64px_28px_1fr_120px] items-center gap-3 px-4 py-2.5">
            <div className="text-sm font-medium opacity-90">{label}</div>
            <WeatherIcon code={d.condition} className="h-5 w-5 opacity-90" strokeWidth={1.25} />
            {/* Range rail: inset shadow gives the empty track depth so the
                filled segment reads as sitting inside a groove. */}
            <div className="relative h-1.5 rounded-pill bg-white/8 shadow-[inset_0_1px_1px_hsl(var(--bg)/0.5)]">
              {/* Token-driven cool→warm→hot fill (info→warning→danger) with a
                  weather-glow bloom so the strip retints with conditions. */}
              <span
                className="absolute h-full rounded-pill bg-gradient-to-r from-info via-warning to-danger shadow-[0_0_8px_-2px_hsl(var(--weather-glow)/0.6)]"
                style={{ left: `${left}%`, width: `${width}%` }}
              />
            </div>
            <div className="flex justify-end gap-3 text-sm tabular-nums">
              <span className="opacity-60">{fmtTemp(d.temperatureMin, units, locale)}</span>
              <span className="font-medium">{fmtTemp(d.temperatureMax, units, locale)}</span>
            </div>
          </div>
        );
      })}
    </div>
  );
}
