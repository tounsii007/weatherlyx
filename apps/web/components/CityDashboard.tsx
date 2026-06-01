'use client';

import { useWeather } from '@weatherlyx/api';
import { fmtTemp } from '@weatherlyx/shared';
import {
  AnimatedBackground,
  ForecastSource,
  HeroWeather,
  HourlyChart,
  SectionHeader,
  Surface,
  useWeatherTheme,
} from '@weatherlyx/ui';
import { useTranslations } from 'next-intl';

import { ActiveAlertsBanner } from '@/components/ActiveAlertsBanner';
import { AdvisoryChips } from '@/components/AdvisoryChips';
import { AiSummaryCard } from '@/components/AiSummaryCard';
import { AirQualityCard } from '@/components/AirQualityCard';
import { ClimateCard } from '@/components/ClimateCard';
import { DailyForecastSection } from '@/components/DailyForecastSection';
import { MinutelyNowcastCard } from '@/components/MinutelyNowcastCard';
import { CityMetricBento } from '@/components/city/CityMetricBento';
import { CitySkeleton } from '@/components/city/CitySkeleton';
import { SunMoonSection } from '@/components/city/SunMoonSection';
import { conditionPhrase, localizedSourceLabels } from '@/components/city/weather-helpers';
import { useApi } from '@/lib/api-context';
import { useUi } from '@/lib/store';

/**
 * CityDashboard — the city detail page.
 *
 * Same building blocks as HomeDashboard but laid out for focused exploration
 * of a single place: bigger hero, separate Sun & Moon section, full 6-tile
 * metric bento, 24-hour scrollable chart, 10-day forecast, AI summary.
 */
export function CityDashboard({ placeId }: { placeId: number }) {
  const t = useTranslations();
  const api = useApi();
  const units = useUi((s) => s.units);
  const wx = useWeather({ client: api, placeId });

  useWeatherTheme(wx.data?.current.condition);

  if (wx.isPending) return <CitySkeleton />;
  if (!wx.data) {
    return (
      <Surface tier="2" radius="2xl" className="p-6 text-center">
        <p className="text-muted-fg">{t('errors.generic')}</p>
      </Surface>
    );
  }

  const placeName = `${wx.data.place.name}, ${wx.data.place.country}`;
  const subtitle = wx.data.place.admin1
    ? `${wx.data.place.admin1} · ${wx.data.place.timezone}`
    : wx.data.place.timezone;

  return (
    <div className="relative space-y-6 sm:space-y-8">
      <AnimatedBackground
        condition={wx.data.current.condition}
        hot={wx.data.current.temperature >= 30}
        className="fixed inset-0 -z-10 opacity-90"
      />

      <ActiveAlertsBanner alerts={wx.data.alerts} />

      <HeroWeather
        current={wx.data.current}
        placeName={placeName}
        subtitle={subtitle}
        units={units}
        locale={wx.data.locale}
        conditionLabel={conditionPhrase(wx.data.current.condition, t)}
        feelsLikeLabel={
          t('weather.feelsLike', { value: '' }).replace(/\s*{?value}?\s*/, '').trim() ||
          'Feels like'
        }
        highLabel={wx.data.daily[0] ? fmtTemp(wx.data.daily[0].temperatureMax, units, wx.data.locale) : undefined}
        lowLabel={wx.data.daily[0] ? fmtTemp(wx.data.daily[0].temperatureMin, units, wx.data.locale) : undefined}
      />

      <AdvisoryChips current={wx.data.current} units={units} />

      {/* Minute-scale "rain starting in X min" nowcast — self-hides when dry. */}
      <MinutelyNowcastCard minutely={wx.data.minutely} units={units} />

      <CityMetricBento
        current={wx.data.current}
        daily={wx.data.daily[0]}
        hourly={wx.data.hourly}
        units={units}
        locale={wx.data.locale}
        t={t}
      />

      <section>
        <SectionHeader eyebrow={t('forecast.now')} title={t('forecast.hourly')} />
        <HourlyChart
          hours={wx.data.hourly.slice(0, 24)}
          units={units}
          locale={wx.data.locale}
          nowLabel={t('forecast.now')}
        />
      </section>

      <SunMoonSection daily={wx.data.daily[0]} locale={wx.data.locale} t={t} />

      <DailyForecastSection days={wx.data.daily} units={units} locale={wx.data.locale} hourly={wx.data.hourly} />

      {wx.data.daily[0] && (
        <ClimateCard
          lat={wx.data.place.lat}
          lon={wx.data.place.lon}
          todayMin={wx.data.daily[0].temperatureMin}
          todayMax={wx.data.daily[0].temperatureMax}
          units={units}
          locale={wx.data.locale}
        />
      )}

      <AirQualityCard data={wx.data.airQuality} />

      <AiSummaryCard placeId={Number(wx.data.place.id ?? placeId)} locale={wx.data.locale} />

      {/* Provenance footer — quiet "Source: … · updated N min ago" line,
          with a blended-confidence chip for ensemble readings. */}
      <ForecastSource
        meta={wx.data.meta}
        locale={wx.data.locale}
        className="pt-1"
        {...localizedSourceLabels(t, wx.data.locale, wx.data.meta)}
      />
    </div>
  );
}
