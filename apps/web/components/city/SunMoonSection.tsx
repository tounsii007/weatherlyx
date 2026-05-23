import type { DailyPoint } from '@weatherlyx/shared';
import { MetricCard, SectionHeader, SunArc, Surface } from '@weatherlyx/ui';
import { Moon, Sun } from 'lucide-react';
import type { useTranslations } from 'next-intl';

import { moonPhaseGlyph } from './weather-helpers';

interface SunMoonProps {
  daily?: DailyPoint | undefined;
  locale: string;
  t: ReturnType<typeof useTranslations>;
}

export function SunMoonSection({ daily, locale, t }: SunMoonProps) {
  if (!daily) return null;
  const sunrise = daily.sunrise ? new Date(daily.sunrise) : null;
  const sunset = daily.sunset ? new Date(daily.sunset) : null;
  if (!sunrise || !sunset) return null;

  const timeFmt = new Intl.DateTimeFormat(locale, { hour: '2-digit', minute: '2-digit' });
  const dayLengthMs = sunset.getTime() - sunrise.getTime();
  const dayLength = `${Math.floor(dayLengthMs / 3_600_000)}h ${Math.floor((dayLengthMs % 3_600_000) / 60_000)}m`;
  const moonGlyph = moonPhaseGlyph(daily.moonPhase);

  return (
    <section>
      <SectionHeader title={`${t('weather.sunrise')} · ${t('weather.sunset')}`} />
      <div className="grid gap-3 md:grid-cols-[1.4fr_1fr]">
        <Surface tier="2" radius="2xl" className="p-5">
          <SunArc
            sunrise={sunrise}
            sunset={sunset}
            sunriseLabel={t('weather.sunrise')}
            sunsetLabel={t('weather.sunset')}
            sunriseTime={timeFmt.format(sunrise)}
            sunsetTime={timeFmt.format(sunset)}
          />
        </Surface>
        <div className="grid grid-cols-2 gap-3 md:grid-cols-1">
          <MetricCard
            label="Day length"
            value={dayLength}
            icon={<Sun className="h-4 w-4" aria-hidden />}
            tone="neutral"
            delay={0.06}
          />
          {daily.moonPhase != null && (
            <MetricCard
              label={t('weather.moonPhase')}
              value={moonGlyph.label}
              hint={moonGlyph.symbol}
              icon={<Moon className="h-4 w-4" aria-hidden />}
              tone="info"
              delay={0.10}
            />
          )}
        </div>
      </div>
    </section>
  );
}
