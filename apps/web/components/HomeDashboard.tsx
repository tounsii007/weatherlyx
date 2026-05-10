'use client';

import { useEffect, useMemo, useState } from 'react';
import { useTranslations } from 'next-intl';
import { useWeather } from '@weatherlyx/api';
import { AnimatedBackground, CurrentWeather, DailyGrid, HourlyStrip } from '@weatherlyx/ui';

import { useApi } from '@/lib/api-context';
import { useUi } from '@/lib/store';
import { CitySearchTrigger } from '@/components/CitySearchTrigger';
import { AiSummaryCard } from '@/components/AiSummaryCard';

export function HomeDashboard() {
  const t = useTranslations();
  const api = useApi();
  const units = useUi((s) => s.units);
  const setGeo = useUi((s) => s.setGeo);
  const lastGeo = useUi((s) => s.lastGeo);

  const [coords, setCoords] = useState<{ lat: number; lon: number } | null>(lastGeo ?? null);

  useEffect(() => {
    if (!('geolocation' in navigator)) return;
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const c = { lat: pos.coords.latitude, lon: pos.coords.longitude };
        setCoords(c);
        setGeo(c.lat, c.lon);
      },
      () => {/* permission denied — fall back to lastGeo or default city */},
      { enableHighAccuracy: false, timeout: 6000, maximumAge: 5 * 60_000 },
    );
  }, [setGeo]);

  const wx = useWeather({
    client: api,
    lat: coords?.lat,
    lon: coords?.lon,
    enabled: coords !== null,
  });

  const condition = wx.data?.current.condition ?? 'partly-cloudy-day';

  const placeName = useMemo(() => {
    if (!wx.data) return '—';
    const { name, country } = wx.data.place;
    return `${name}, ${country}`;
  }, [wx.data]);

  return (
    <div className="relative">
      <AnimatedBackground condition={condition} className="rounded-3xl" />

      <div className="flex items-center justify-between mb-6">
        <h1 className="font-display text-2xl tracking-tight">{t('app.name')}</h1>
        <CitySearchTrigger />
      </div>

      {wx.isPending && coords == null ? (
        <p className="opacity-70">{t('errors.location.denied')}</p>
      ) : null}

      {wx.data ? (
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

          <AiSummaryCard placeId={Number(wx.data.place.id ?? 0)} locale={wx.data.locale} />
        </div>
      ) : null}
    </div>
  );
}
