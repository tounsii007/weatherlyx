'use client';

import { useWeather } from '@weatherlyx/api';
import {
  AnimatedBackground,
  DailyForecast,
  HeroWeather,
  HourlyChart,
  SectionHeader,
  Surface,
  useWeatherTheme,
} from '@weatherlyx/ui';
import { useTranslations } from 'next-intl';

import { ActiveAlertsBanner } from '@/components/ActiveAlertsBanner';
import { AdvisoryChips } from '@/components/AdvisoryChips';
import { AirQualityCard } from '@/components/AirQualityCard';
import { AiSummaryCard } from '@/components/AiSummaryCard';
import { CityMetricBento } from '@/components/city/CityMetricBento';
import { CitySkeleton } from '@/components/city/CitySkeleton';
import { SunMoonSection } from '@/components/city/SunMoonSection';
import { conditionPhrase } from '@/components/city/weather-helpers';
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
    <div className="relative space-y-6">
      <AnimatedBackground
        condition={wx.data.current.condition}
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
      />

      <AdvisoryChips current={wx.data.current} units={units} />

      <CityMetricBento
        current={wx.data.current}
        daily={wx.data.daily[0]}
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

      <section>
        <SectionHeader
          eyebrow={`${wx.data.daily.length} days`}
          title={t('forecast.daily', { n: wx.data.daily.length })}
        />
        <DailyForecast
          days={wx.data.daily}
          units={units}
          locale={wx.data.locale}
          todayLabel={t('forecast.today')}
          tomorrowLabel={t('forecast.tomorrow')}
        />
      </section>

      <AirQualityCard data={wx.data.airQuality} />

      <AiSummaryCard placeId={Number(wx.data.place.id ?? placeId)} locale={wx.data.locale} />
    </div>
  );
}
