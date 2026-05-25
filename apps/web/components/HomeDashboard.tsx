'use client';

import { useWeather } from '@weatherlyx/api';
import { fmtWind, fmtPrecip } from '@weatherlyx/shared';
import type {
  CurrentWeather as CurrentWx,
  DailyPoint,
  HourlyPoint,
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
  AlertTriangle,
  ArrowDown, ArrowUp, Cloud, Compass, Droplet, Droplets, Eye, Gauge, Minus, RefreshCcw, Search, Sun, Sunrise, Sunset, Wind,
} from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useEffect, useMemo, useState } from 'react';

import { ActiveAlertsBanner } from '@/components/ActiveAlertsBanner';
import { AdvisoryChips } from '@/components/AdvisoryChips';
import { AiSummaryCard } from '@/components/AiSummaryCard';
import { AirQualityCard } from '@/components/AirQualityCard';
import { CitySearchTrigger } from '@/components/CitySearchTrigger';
import { UnitsToggle } from '@/components/UnitsToggle';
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
        <div className="flex items-center gap-2">
          <UnitsToggle />
          <CitySearchTrigger />
        </div>
      </header>

      {/* No coords yet — show an inviting empty state with two paths
          forward (allow geolocation, or search a city) instead of the
          previous bare error message. */}
      {coords == null && !wx.isPending && <NoLocationPanel onSearch={() => {/* CitySearchTrigger handles via ⌘K */}} />}
      {coords == null && wx.isPending && <HomeSkeleton />}

      {/* Coords resolved, data loading → skeletons */}
      {wx.isPending && coords != null && <HomeSkeleton />}

      {/* Network / API error after we have coords */}
      {wx.isError && coords != null && (
        <ErrorPanel
          message={t('errors.generic')}
          onRetry={() => wx.refetch()}
          retryLabel={t.has('common.retry') ? t('common.retry') : 'Retry'}
        />
      )}

      {/* Loaded */}
      {wx.data && (
        <>
          {/* Surface any active alerts above the hero so the user sees them
              before the friendly weather panel.  Banner self-hides when no
              relevant severity is active. */}
          <ActiveAlertsBanner alerts={wx.data.alerts} />

          <HeroWeather
            current={wx.data.current}
            placeName={placeName}
            subtitle={formatLastUpdated(wx.data.current.observedAt, wx.data.locale, t)}
            units={units}
            locale={wx.data.locale}
            conditionLabel={conditionPhrase(wx.data.current.condition, t)}
            feelsLikeLabel={t('weather.feelsLike', { value: '' }).replace(/\s*{?value}?\s*/, '').trim() || 'Feels like'}
          />

          <AdvisoryChips current={wx.data.current} units={units} />

          <MetricBento
            current={wx.data.current}
            daily={wx.data.daily[0]}
            hourly={wx.data.hourly}
            units={units}
            locale={wx.data.locale}
            t={t}
          />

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

          <AirQualityCard data={wx.data.airQuality} />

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
  /** Hourly series — used to compute pressure trend (rising/falling/steady)
   *  by comparing current vs. T+3h. */
  hourly?: HourlyPoint[];
  units: Units;
  locale: string;
  t: ReturnType<typeof useTranslations>;
}

function MetricBento({ current, daily, hourly, units, locale, t }: MetricBentoProps) {
  const sunrise = daily?.sunrise ? new Date(daily.sunrise) : null;
  const sunset = daily?.sunset ? new Date(daily.sunset) : null;
  const timeFmt = new Intl.DateTimeFormat(locale, { hour: '2-digit', minute: '2-digit' });

  // Build optional tiles up-front — only render those whose data is present
  // so the grid doesn't sprout permanent '—' placeholders for fields the
  // provider can't fill (e.g. Open-Meteo never returns dew point).
  const hasCloud   = current.cloudCover != null;
  const hasDew     = current.dewPoint != null;

  // Wind hint: prefer "G 65 km/h" gust if present, else cardinal direction.
  const windHint = (() => {
    if (current.windGust != null && current.windSpeed != null && current.windGust > current.windSpeed * 1.15) {
      return `${current.windDirection?.cardinal ?? ''} · G ${fmtWind(current.windGust, units, locale)}`.trim();
    }
    return current.windDirection?.cardinal;
  })();

  // Pressure trend over the next ~3 hours. Rising > 0.5 hPa → fair weather
  // ahead; falling > 0.5 hPa → storm risk; otherwise steady.
  const trend = pressureTrend(current.pressure, hourly);

  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
      <MetricCard
        label={t('weather.wind')}
        value={current.windSpeed != null ? fmtWind(current.windSpeed, units, locale) : '—'}
        hint={windHint}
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
        hint={trend ? trendLabel(trend, t) : undefined}
        icon={
          trend === 'rising'  ? <ArrowUp className="h-4 w-4" aria-hidden />
            : trend === 'falling' ? <ArrowDown className="h-4 w-4" aria-hidden />
            : trend === 'steady'  ? <Minus className="h-4 w-4" aria-hidden />
            : <Gauge className="h-4 w-4" aria-hidden />
        }
        tone={trend === 'falling' ? 'warning' : trend === 'rising' ? 'success' : 'neutral'}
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
      {hasCloud && (
        <MetricCard
          label={t.has('weather.cloudCover') ? t('weather.cloudCover' as never) : 'Cloud cover'}
          value={`${Math.round(current.cloudCover ?? 0)}%`}
          icon={<Cloud className="h-4 w-4" aria-hidden />}
          progress={(current.cloudCover ?? 0) / 100}
          tone="neutral"
          delay={0.26}
        />
      )}
      {hasDew && (
        <MetricCard
          label={t.has('weather.dewPoint') ? t('weather.dewPoint' as never) : 'Dew point'}
          value={`${Math.round(current.dewPoint ?? 0)}°`}
          icon={<Droplet className="h-4 w-4" aria-hidden />}
          tone="info"
          delay={0.30}
        />
      )}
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

type PressureTrend = 'rising' | 'falling' | 'steady';

/** Compare current pressure with the value ~3 hours out. Returns null when
 *  we don't have enough data (no hourly, no pressure, etc.). */
function pressureTrend(
  current: number | null,
  hourly: HourlyPoint[] | undefined,
): PressureTrend | null {
  if (current == null || !hourly || hourly.length < 4) return null;
  const future = hourly[3]?.pressure;
  if (future == null) return null;
  const delta = future - current;
  if (delta > 0.5) return 'rising';
  if (delta < -0.5) return 'falling';
  return 'steady';
}

function trendLabel(trend: PressureTrend, t: ReturnType<typeof useTranslations>): string {
  const k = `weather.pressureTrend.${trend}`;
  return t.has(k) ? t(k as never) : trend;
}

/**
 * Build the hero subtitle: "{lat}°,{lon}° · Updated 3m ago" or similar.
 *
 * We render the relative time in the user's locale via Intl.RelativeTimeFormat
 * so "vor 3 Min." comes out correctly for de-DE without us hand-writing every
 * plural rule.
 */
function formatLastUpdated(
  observedAt: string,
  locale: string,
  t: ReturnType<typeof useTranslations>,
): string {
  const ageMs = Date.now() - new Date(observedAt).getTime();
  const ageMin = Math.round(ageMs / 60_000);
  if (ageMin < 1) {
    return t.has('weather.justNow') ? t('weather.justNow' as never) : 'Updated just now';
  }
  let value: string;
  try {
    const rtf = new Intl.RelativeTimeFormat(locale, { numeric: 'auto' });
    // -ageMin because RelativeTimeFormat expects past values as negative.
    // The "minute" unit also yields "2 hours ago" when ageMin > 60 with
    // bestFit logic, but we keep "minute" here for predictability under
    // small values.  For > 60 min, switch to hours.
    if (ageMin >= 60) {
      const h = Math.round(ageMin / 60);
      value = rtf.format(-h, 'hour').replace(/^[^0-9]*/, '').trim();
    } else {
      value = rtf.format(-ageMin, 'minute').replace(/^[^0-9]*/, '').trim();
    }
  } catch {
    value = `${ageMin}m`;
  }
  if (t.has('weather.lastUpdated')) {
    // next-intl's typed `t` doesn't accept values for arbitrary keys reached via
    // `t.has`; cast to the loose ICU signature for this fallback path.
    return (t as unknown as (key: string, values: Record<string, unknown>) => string)(
      'weather.lastUpdated',
      { value },
    );
  }
  return `Updated ${value} ago`;
}

// ----------------------------------------------------------------------------
// Empty / error panels — replace the previous bare error sentences. Both
// take user-friendly icons + clear next steps so a denied geo prompt is a
// gentle invitation rather than a dead end.
// ----------------------------------------------------------------------------
function NoLocationPanel({ onSearch }: { onSearch: () => void }) {
  const t = useTranslations();
  return (
    <div className="rounded-2xl border border-white/8 bg-surface-2/60 p-8 text-center backdrop-blur-glass">
      <div className="mx-auto grid h-14 w-14 place-items-center rounded-full bg-weather/15 text-weather">
        <Compass className="h-6 w-6" aria-hidden />
      </div>
      <h2 className="mt-4 font-display text-fluid-lg font-semibold text-fg">
        {t.has('errors.location.denied') ? t('errors.location.denied') : 'Allow location or search a place'}
      </h2>
      <p className="mt-1 text-fluid-sm text-muted-fg">
        {t.has('errors.location.body')
          ? t('errors.location.body' as never)
          : 'Pick a city in the search to see its weather, or grant location access for an instant local forecast.'}
      </p>
      <div className="mt-5 inline-flex flex-wrap items-center justify-center gap-2">
        <button
          type="button"
          onClick={onSearch}
          className="inline-flex items-center gap-2 rounded-pill bg-weather px-4 py-2 text-fluid-sm font-medium text-white shadow-glow-sm transition-transform active:scale-[0.97]"
        >
          <Search className="h-4 w-4" aria-hidden />
          {t.has('common.search') ? t('common.search') : 'Search'}
        </button>
      </div>
    </div>
  );
}

function ErrorPanel({
  message, onRetry, retryLabel,
}: { message: string; onRetry: () => void; retryLabel: string }) {
  return (
    <div className="rounded-2xl border border-danger/30 bg-danger/10 p-6 text-center backdrop-blur-glass">
      <div className="mx-auto grid h-12 w-12 place-items-center rounded-full bg-danger/20 text-danger">
        <AlertTriangle className="h-5 w-5" aria-hidden />
      </div>
      <p className="mt-3 text-fluid-sm text-fg/90">{message}</p>
      <button
        type="button"
        onClick={onRetry}
        className="mt-4 inline-flex items-center gap-2 rounded-pill border border-white/10 bg-surface-2/80 px-4 py-2 text-fluid-sm font-medium text-fg transition-transform active:scale-[0.97] hover:bg-surface-3/90"
      >
        <RefreshCcw className="h-4 w-4" aria-hidden />
        {retryLabel}
      </button>
    </div>
  );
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
