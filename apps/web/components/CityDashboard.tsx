'use client';

import { useTranslations } from 'next-intl';
import { useWeather } from '@weatherlyx/api';
import { AnimatedBackground, CurrentWeather, DailyGrid, HourlyStrip } from '@weatherlyx/ui';

import { useApi } from '@/lib/api-context';
import { useUi } from '@/lib/store';

export function CityDashboard({ placeId }: { placeId: number }) {
  const t = useTranslations();
  const api = useApi();
  const units = useUi((s) => s.units);
  const wx = useWeather({ client: api, placeId });

  if (!wx.data) return null;
  const placeName = `${wx.data.place.name}, ${wx.data.place.country}`;

  return (
    <div className="relative">
      <AnimatedBackground condition={wx.data.current.condition} className="rounded-3xl" />
      <h1 className="font-display text-2xl tracking-tight mb-6">{wx.data.place.name}</h1>
      <div className="space-y-5">
        <CurrentWeather
          current={wx.data.current}
          placeName={placeName}
          units={units}
          locale={wx.data.locale}
          t={(key, vars) => t(key as never, vars as never)}
        />
        <section>
          <h2 className="mb-2 text-sm uppercase tracking-widest opacity-70">
            {t('forecast.hourly')}
          </h2>
          <HourlyStrip hours={wx.data.hourly.slice(0, 24)} units={units} locale={wx.data.locale} />
        </section>
        <section>
          <h2 className="mb-2 text-sm uppercase tracking-widest opacity-70">
            {t('forecast.daily', { n: wx.data.daily.length })}
          </h2>
          <DailyGrid days={wx.data.daily} units={units} locale={wx.data.locale} />
        </section>
      </div>
    </div>
  );
}
