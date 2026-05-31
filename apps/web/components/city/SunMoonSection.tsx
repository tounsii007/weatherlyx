import type { DailyPoint } from '@weatherlyx/shared';
import { MetricCard, SectionHeader, SunArc, Surface } from '@weatherlyx/ui';
import { Moon, Sun } from 'lucide-react';
import type { useTranslations } from 'next-intl';

import { dayLengthLabel, moonIllumination, moonPhaseGlyph } from './weather-helpers';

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
  const dayLength = dayLengthLabel(sunrise, sunset);
  const moonGlyph = moonPhaseGlyph(daily.moonPhase);
  const illum = moonIllumination(daily.moonPhase);
  const dayLengthLabelText = t.has('weather.dayLength') ? t('weather.dayLength' as never) : 'Day length';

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
            label={dayLengthLabelText}
            value={dayLength}
            hint={`${timeFmt.format(sunrise)} – ${timeFmt.format(sunset)}`}
            icon={<Sun className="h-4 w-4" aria-hidden />}
            tone="warning"
            delay={0.06}
          />
          {daily.moonPhase != null && (
            <MetricCard
              label={t('weather.moonPhase')}
              value={moonGlyph.label}
              aside={moonGlyph.symbol}
              hint={illum != null ? `${illum}% illuminated` : undefined}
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
