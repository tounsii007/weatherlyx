'use client';

import { useWeather } from '@weatherlyx/api';
import { fmtWind, fmtPrecip } from '@weatherlyx/shared';
import type {
  CurrentWeather as CurrentWx,
  DailyPoint,
  Units,
  WeatherConditionCode,
} from '@weatherlyx/shared';
import {
  AnimatedBackground,
  DailyForecast,
  HeroWeather,
  HourlyChart,
  MetricCard,
  SectionHeader,
  Skeleton,
  useWeatherTheme,
} from '@weatherlyx/ui';
import {
  Droplets, Eye, Gauge, Sun, Sunrise, Sunset, Wind,
} from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useEffect, useMemo, useState } from 'react';

import { AiSummaryCard } from '@/components/AiSummaryCard';
import { CitySearchTrigger } from '@/components/CitySearchTrigger';
import { useApi } from '@/lib/api-context';
import { useUi } from '@/lib/store';

interface HomeDashboardProps {
  /** Edge-geo hint from middleware (Cloudflare/Vercel headers). Lets us paint a
   *  real forecast on the first SSR pass without a browser permission prompt. */
  initialGeo?: { lat: number; lon: number; country?: string | null; timezone?: string | null } | null;
}

/**
 * HomeDashboard — the landing screen.
 *
 * Layout (top-to-bottom):
 *   1. PageHeader (logo + search trigger)
 *   2. HeroWeather — big animated headline card with condition halo
 *   3. MetricBento — 6-tile bento grid of secondary stats (wind, humidity,
 *      UV, pressure, visibility, sunrise/sunset)
 *   4. HourlyChart — 24-hour scrolling strip with SVG temperature trend
 *   5. DailyForecast — 7-10 day list with normalised temp range bars
 *   6. AiSummaryCard — AI-narrated, regenerable summary of today's weather
 *
 * Theming: the `useWeatherTheme` hook retints CSS custom properties so cards,
 * buttons, and accents shift palette based on current conditions.  Cloudy day
 * looks like cool slate; thunderstorm flips the whole UI to electric violet.
 */
export function HomeDashboard({ initialGeo }: HomeDashboardProps) {
  const t = useTranslations();
  const api = useApi();
  const units = useUi((s) => s.units);
  const setGeo = useUi((s) => s.setGeo);
  const lastGeo = useUi((s) => s.lastGeo);

  // Priority: persisted user pick → edge-geo hint → null (waits for browser API)
  const initial =
    lastGeo
      ? { lat: lastGeo.lat, lon: lastGeo.lon }
      : initialGeo
        ? { lat: initialGeo.lat, lon: initialGeo.lon }
        : null;

  const [coords, setCoords] = useState<{ lat: number; lon: number } | null>(initial);

  useEffect(() => {
    if (!('geolocation' in navigator)) return;
    if (coords) return;
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const c = { lat: pos.coords.latitude, lon: pos.coords.longitude };
        setCoords(c);
        setGeo(c.lat, c.lon);
      },
      () => {/* user said no — keep edge-geo or null */},
      { enableHighAccuracy: false, timeout: 6000, maximumAge: 5 * 60_000 },
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const wx = useWeather({
    client: api,
    ...(coords ? { lat: coords.lat, lon: coords.lon } : {}),
    enabled: coords !== null,
  });

  // Retint the entire UI based on current condition (canonical code).
  useWeatherTheme(wx.data?.current.condition);

  const condition = wx.data?.current.condition ?? 'partly-cloudy-day';

  const placeName = useMemo(() => {
    if (!wx.data) return '—';
    const { name, country } = wx.data.place;
    return `${name}, ${country}`;
  }, [wx.data]);

  return (
    <div className="relative space-y-6">
      {/* Page-wide ambient background — sits behind every card */}
      <AnimatedBackground condition={condition} className="fixed inset-0 -z-10 opacity-90" />

      <header className="flex items-center justify-between gap-3">
        <h1 className="font-display text-fluid-xl font-semibold tracking-tight-x">
          {t('app.name')}
        </h1>
        <CitySearchTrigger />
      </header>

      {/* No coords yet → show search prompt */}
      {wx.isPending && coords == null && (
        <div className="rounded-2xl border border-white/8 bg-surface-2/60 p-6 text-center backdrop-blur-glass">
          <p className="text-muted-fg">{t('errors.location.denied')}</p>
        </div>
      )}

      {/* Coords resolved, data loading → skeletons */}
      {wx.isPending && coords != null && <HomeSkeleton />}

      {/* Loaded */}
      {wx.data && (
        <>
          <HeroWeather
            current={wx.data.current}
            placeName={placeName}
            units={units}
            locale={wx.data.locale}
            conditionLabel={conditionPhrase(wx.data.current.condition, t)}
            feelsLikeLabel={t('weather.feelsLike', { value: '' }).replace(/\s*{?value}?\s*/, '').trim() || 'Feels like'}
          />

          <MetricBento current={wx.data.current} daily={wx.data.daily[0]} units={units} locale={wx.data.locale} t={t} />

          <section>
            <SectionHeader eyebrow={t('forecast.now')} title={t('forecast.hourly')} />
            <HourlyChart hours={wx.data.hourly.slice(0, 24)} units={units} locale={wx.data.locale} nowLabel={t('forecast.now')} />
          </section>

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

          <AiSummaryCard placeId={Number(wx.data.place.id ?? 0)} locale={wx.data.locale} />
        </>
      )}
    </div>
  );
}

// ----------------------------------------------------------------------------
// Metric bento grid — 6 tiles of secondary stats, animated in with stagger.
// ----------------------------------------------------------------------------
interface MetricBentoProps {
  current: CurrentWx;
  /** First day of the daily forecast (used for sunrise/sunset).  `undefined`
   *  when the daily array is empty — exactOptionalPropertyTypes requires the
   *  call-site type to surface this. */
  daily?: DailyPoint | undefined;
  units: Units;
  locale: string;
  t: ReturnType<typeof useTranslations>;
}

function MetricBento({ current, daily, units, locale, t }: MetricBentoProps) {
  const sunrise = daily?.sunrise ? new Date(daily.sunrise) : null;
  const sunset = daily?.sunset ? new Date(daily.sunset) : null;
  const timeFmt = new Intl.DateTimeFormat(locale, { hour: '2-digit', minute: '2-digit' });

  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
      <MetricCard
        label={t('weather.wind')}
        value={current.windSpeed != null ? fmtWind(current.windSpeed, units, locale) : '—'}
        hint={current.windDirection ? `${current.windDirection.cardinal}` : undefined}
        icon={<Wind className="h-4 w-4" aria-hidden />}
        tone="info"
        delay={0.02}
        live
      />
      <MetricCard
        label={t('weather.humidity')}
        value={`${Math.round(current.humidity)}%`}
        icon={<Droplets className="h-4 w-4" aria-hidden />}
        progress={current.humidity / 100}
        tone="weather"
        delay={0.06}
      />
      <MetricCard
        label={t('weather.uv')}
        value={current.uvIndex != null ? String(Math.round(current.uvIndex)) : '—'}
        hint={uvHint(current.uvIndex)}
        icon={<Sun className="h-4 w-4" aria-hidden />}
        progress={current.uvIndex != null ? Math.min(1, current.uvIndex / 11) : undefined}
        tone={uvTone(current.uvIndex)}
        delay={0.10}
      />
      <MetricCard
        label={t('weather.pressure')}
        value={current.pressure != null ? `${Math.round(current.pressure)} hPa` : '—'}
        icon={<Gauge className="h-4 w-4" aria-hidden />}
        tone="neutral"
        delay={0.14}
      />
      <MetricCard
        label={t('weather.visibility')}
        value={current.visibilityKm != null ? `${current.visibilityKm.toFixed(0)} km` : '—'}
        icon={<Eye className="h-4 w-4" aria-hidden />}
        tone="neutral"
        delay={0.18}
      />
      <MetricCard
        label={`${t('weather.sunrise')} · ${t('weather.sunset')}`}
        value={
          sunrise && sunset
            ? `${timeFmt.format(sunrise)} · ${timeFmt.format(sunset)}`
            : '—'
        }
        hint={current.precipitationMm != null ? fmtPrecip(current.precipitationMm, units, locale) : undefined}
        icon={current.isDay
          ? <Sunset className="h-4 w-4" aria-hidden />
          : <Sunrise className="h-4 w-4" aria-hidden />}
        tone="warning"
        delay={0.22}
      />
    </div>
  );
}

function uvHint(uv: number | null): string | undefined {
  if (uv == null) return undefined;
  if (uv >= 11) return 'Extreme';
  if (uv >= 8)  return 'Very high';
  if (uv >= 6)  return 'High';
  if (uv >= 3)  return 'Moderate';
  return 'Low';
}

function uvTone(uv: number | null): 'success' | 'warning' | 'danger' | 'neutral' {
  if (uv == null) return 'neutral';
  if (uv >= 8) return 'danger';
  if (uv >= 6) return 'warning';
  if (uv >= 3) return 'warning';
  return 'success';
}

function conditionPhrase(
  code: WeatherConditionCode,
  t: ReturnType<typeof useTranslations>,
): string {
  // Every WeatherConditionCode has a `conditions.<code>` entry across all
  // locales (validated by packages/i18n/scripts/check.mjs), so a direct
  // lookup is safe and avoids the cost of t.has().
  return t(`conditions.${code}`);
}

// ----------------------------------------------------------------------------
// Skeleton for the loading state, matching the bento + chart + list layout.
// ----------------------------------------------------------------------------
function HomeSkeleton() {
  return (
    <div className="space-y-6">
      <Skeleton className="h-56 w-full rounded-3xl" />
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        {Array.from({ length: 6 }).map((_, i) => (
          <Skeleton key={i} className="h-24 rounded-2xl" />
        ))}
      </div>
      <Skeleton className="h-36 w-full rounded-2xl" />
      <Skeleton className="h-80 w-full rounded-2xl" />
    </div>
  );
}
