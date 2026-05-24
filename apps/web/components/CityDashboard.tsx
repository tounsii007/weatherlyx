'use client';

import { useWeather } from '@weatherlyx/api';
import type {
  CurrentWeather as CurrentWx,
  DailyPoint,
  HourlyPoint,
  Units,
  WeatherConditionCode,
} from '@weatherlyx/shared';
import { fmtPrecip, fmtWind } from '@weatherlyx/shared';
import {
  AnimatedBackground,
  DailyForecast,
  HeroWeather,
  HourlyChart,
  MetricCard,
  SectionHeader,
  Skeleton,
  SunArc,
  Surface,
  WindCompass,
  useWeatherTheme,
} from '@weatherlyx/ui';
import {
  ArrowDown, ArrowUp, Cloud, Droplet, Droplets, Eye, Gauge, Minus, Moon, Sun, Wind,
} from 'lucide-react';
import { useTranslations } from 'next-intl';

import { ActiveAlertsBanner } from '@/components/ActiveAlertsBanner';
import { AdvisoryChips } from '@/components/AdvisoryChips';
import { AirQualityCard } from '@/components/AirQualityCard';
import { AiSummaryCard } from '@/components/AiSummaryCard';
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

  // Retint the entire UI based on current condition.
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
        subtitle={`${subtitle} · ${formatLastUpdated(wx.data.current.observedAt, wx.data.locale, t)}`}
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
        hourly={wx.data.hourly}
        units={units}
        locale={wx.data.locale}
        t={t}
      />

      <WindSection
        current={wx.data.current}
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

// ----------------------------------------------------------------------------
// Wind details — compass + speed + gust + direction, broken out from the
// metric bento so the visual heft matches the importance of wind for outdoor
// planning.
// ----------------------------------------------------------------------------
interface WindSectionProps {
  current: CurrentWx;
  units: Units;
  locale: string;
  t: ReturnType<typeof useTranslations>;
}

function WindSection({ current, units, locale, t }: WindSectionProps) {
  if (current.windSpeed == null && current.windDirection == null) return null;
  const dirDeg = current.windDirection?.degrees ?? null;
  const cardinal = current.windDirection?.cardinal ?? undefined;
  const speedText = current.windSpeed != null ? fmtWind(current.windSpeed, units, locale) : '—';
  const gustText = current.windGust != null ? fmtWind(current.windGust, units, locale) : null;

  return (
    <section>
      <SectionHeader title={t('weather.wind')} />
      <Surface tier="2" radius="2xl" className="grid grid-cols-[auto_1fr] items-center gap-5 p-5">
        <WindCompass
          degrees={dirDeg}
          cardinal={cardinal ?? ''}
          speedLabel={speedText}
          size={108}
        />
        <div className="grid gap-2 text-fluid-sm">
          <div className="flex justify-between">
            <span className="text-muted-fg">{t('weather.wind')}</span>
            <span className="font-semibold tabular-nums text-fg">{speedText}</span>
          </div>
          {gustText && (
            <div className="flex justify-between">
              <span className="text-muted-fg">{t('weather.gust')}</span>
              <span className="font-semibold tabular-nums text-warning">{gustText}</span>
            </div>
          )}
          {cardinal && (
            <div className="flex justify-between">
              <span className="text-muted-fg">Direction</span>
              <span className="tabular-nums text-fg">{cardinal}{dirDeg != null ? ` · ${Math.round(dirDeg)}°` : ''}</span>
            </div>
          )}
        </div>
      </Surface>
    </section>
  );
}

// ----------------------------------------------------------------------------
// Sun & Moon — dedicated section on the city page.  Shows sunrise/sunset
// times, day length, and the moon-phase glyph (computed from `daily.moonPhase`).
// ----------------------------------------------------------------------------
interface SunMoonProps {
  daily?: DailyPoint | undefined;
  locale: string;
  t: ReturnType<typeof useTranslations>;
}

function SunMoonSection({ daily, locale, t }: SunMoonProps) {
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
        {/* SunArc — the headline visual for this section */}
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
        {/* Day length + moon phase as a stacked pair */}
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

// ----------------------------------------------------------------------------
// Same metric bento as HomeDashboard — kept identical so the visual rhythm
// matches when navigating between home and city.
// ----------------------------------------------------------------------------
interface CityMetricBentoProps {
  current: CurrentWx;
  daily?: DailyPoint | undefined;
  hourly?: HourlyPoint[];
  units: Units;
  locale: string;
  t: ReturnType<typeof useTranslations>;
}

function CityMetricBento({ current, daily, hourly, units, locale, t }: CityMetricBentoProps) {
  const hasCloud = current.cloudCover != null;
  const hasDew = current.dewPoint != null;
  const windHint = (() => {
    if (current.windGust != null && current.windSpeed != null && current.windGust > current.windSpeed * 1.15) {
      return `${current.windDirection?.cardinal ?? ''} · G ${fmtWind(current.windGust, units, locale)}`.trim();
    }
    return current.windDirection?.cardinal;
  })();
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
        label={t('weather.precipitation')}
        value={current.precipitationMm != null ? fmtPrecip(current.precipitationMm, units, locale) : '—'}
        hint={daily?.precipitationProbability != null
          ? `${Math.round(daily.precipitationProbability)}% chance`
          : undefined}
        icon={<Droplets className="h-4 w-4" aria-hidden />}
        tone="info"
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

// ----------------------------------------------------------------------------
// Helpers
// ----------------------------------------------------------------------------

function uvHint(uv: number | null): string | undefined {
  if (uv == null) return undefined;
  if (uv >= 11) return 'Extreme';
  if (uv >= 8) return 'Very high';
  if (uv >= 6) return 'High';
  if (uv >= 3) return 'Moderate';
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
  return t(`conditions.${code}`);
}

type PressureTrend = 'rising' | 'falling' | 'steady';

function pressureTrend(current: number | null, hourly: HourlyPoint[] | undefined): PressureTrend | null {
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
    return t('weather.lastUpdated' as never, { value });
  }
  return `Updated ${value} ago`;
}

/** Map normalised moon phase (0..1) to a unicode glyph + label. */
function moonPhaseGlyph(phase: number | null): { symbol: string; label: string } {
  if (phase == null) return { symbol: '·', label: '—' };
  // 8 phases distributed across [0, 1)
  const buckets: { symbol: string; label: string }[] = [
    { symbol: '🌑', label: 'New moon' },
    { symbol: '🌒', label: 'Waxing crescent' },
    { symbol: '🌓', label: 'First quarter' },
    { symbol: '🌔', label: 'Waxing gibbous' },
    { symbol: '🌕', label: 'Full moon' },
    { symbol: '🌖', label: 'Waning gibbous' },
    { symbol: '🌗', label: 'Last quarter' },
    { symbol: '🌘', label: 'Waning crescent' },
  ];
  const idx = Math.min(buckets.length - 1, Math.round(phase * 8) % 8);
  // `idx` is always in-range so the lookup is non-undefined; fall back to '—'
  // rather than `!` to satisfy lint without losing strictness elsewhere.
  return buckets[idx] ?? { symbol: '·', label: '—' };
}

// ----------------------------------------------------------------------------
// Skeleton matching the new layout exactly so the loading state doesn't pop.
// ----------------------------------------------------------------------------
function CitySkeleton() {
  return (
    <div className="space-y-6">
      <Skeleton className="h-56 w-full rounded-3xl" />
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        {Array.from({ length: 6 }).map((_, i) => (
          <Skeleton key={i} className="h-24 rounded-2xl" />
        ))}
      </div>
      <Skeleton className="h-36 w-full rounded-2xl" />
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        {Array.from({ length: 3 }).map((_, i) => (
          <Skeleton key={i} className="h-24 rounded-2xl" />
        ))}
      </div>
      <Skeleton className="h-80 w-full rounded-2xl" />
    </div>
  );
}
