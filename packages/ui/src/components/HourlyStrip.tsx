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
    <div className={cn('flex gap-3 overflow-x-auto pb-2 snap-x scrollbar-none mask-fade-x', className)}>
      {hours.map((h, i) => {
        const date = new Date(h.time);
        const isNow = i === 0;
        const label = isNow ? '—' : new Intl.DateTimeFormat(locale, { hour: 'numeric' }).format(date);
        return (
          <div
            key={h.time}
            className={cn(
              'group snap-start min-w-[64px] rounded-xl border px-2 py-3 text-center backdrop-blur-glass transition-colors duration-flow',
              // "Now" cell wears the live weather accent (border + soft fill +
              // glow) so the current hour pops against the rest of the strip.
              isNow
                ? 'border-weather/40 bg-weather-soft shadow-glow-sm'
                : 'border-white/10 bg-white/6 hover:border-weather/25 hover:bg-weather-soft',
            )}
          >
            <div className={cn('text-xs', isNow ? 'font-semibold text-weather' : 'opacity-70')}>{label}</div>
            <WeatherIcon
              code={h.condition}
              className={cn('mx-auto my-1 h-6 w-6', isNow && 'text-weather drop-shadow-[0_0_8px_hsl(var(--weather-glow)/0.55)]')}
              strokeWidth={1.25}
            />
            <div className="text-sm font-medium tabular-nums">
              {fmtTemp(h.temperature, units, locale)}
            </div>
            {h.precipitationProbability != null && h.precipitationProbability > 10 ? (
              <div className="mt-0.5 inline-flex items-center gap-0.5 text-[11px] tabular-nums text-info">
                {Math.round(h.precipitationProbability)}%
              </div>
            ) : null}
          </div>
        );
      })}
    </div>
  );
}
