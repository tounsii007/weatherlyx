import { Injectable } from '@nestjs/common';
import { wmoToCondition, conditionToIcon, degreesToCardinal, type AirQuality } from '@weatherlyx/shared';

import {
  WeatherProvider,
  type ProviderCapabilities,
  type CostTier,
  type WeatherQuery,
  type HealthState,
  type NormalizedWeather,
} from './provider.interface.js';

interface OmResponse {
  timezone: string;
  current: Record<string, number | string>;
  hourly: { time: string[] } & Record<string, (number | null)[]>;
  daily:  { time: string[] } & Record<string, (number | null)[]>;
  minutely_15?: { time: string[] } & Record<string, (number | null)[]>;
}

/**
 * Open-Meteo — free, global, no key. Default primary provider.
 * Docs: https://open-meteo.com/en/docs
 */
@Injectable()
export class OpenMeteoProvider extends WeatherProvider {
  readonly name = 'open-meteo';
  readonly costTier: CostTier = 'free';
  readonly regions = null;
  readonly capabilities: ProviderCapabilities = {
    current: true, hourly: true, daily: true,
    airQuality: true, pollen: true, alerts: false, radar: false, historical: true,
  };

  private readonly base = process.env['OPEN_METEO_BASE'] ?? 'https://api.open-meteo.com';
  private readonly aqBase = process.env['OPEN_METEO_AQ_BASE'] ?? 'https://air-quality-api.open-meteo.com';
  private rolling: number[] = [];
  private errorWindow: { at: number; ok: boolean }[] = [];

  async health(): Promise<HealthState> {
    const last5min = this.errorWindow.filter((e) => Date.now() - e.at < 300_000);
    const errs = last5min.filter((e) => !e.ok).length;
    return {
      ok: true,
      p95Ms: this.percentile(this.rolling, 95),
      errorRate: last5min.length === 0 ? 0 : errs / last5min.length,
    };
  }

  async weather(q: WeatherQuery): Promise<NormalizedWeather> {
    const sp = new URLSearchParams({
      latitude: String(q.lat),
      longitude: String(q.lon),
      timezone: 'auto',
      current: [
        'temperature_2m', 'apparent_temperature', 'relative_humidity_2m',
        'pressure_msl', 'cloud_cover', 'is_day', 'weather_code',
        'wind_speed_10m', 'wind_direction_10m', 'wind_gusts_10m',
        'precipitation', 'snowfall', 'visibility',
      ].join(','),
      hourly: [
        'temperature_2m', 'apparent_temperature', 'precipitation', 'precipitation_probability',
        'wind_speed_10m', 'wind_gusts_10m', 'cloud_cover', 'relative_humidity_2m',
        'pressure_msl', 'uv_index', 'is_day', 'weather_code',
      ].join(','),
      daily: [
        'temperature_2m_min', 'temperature_2m_max', 'precipitation_sum', 'precipitation_probability_max',
        'wind_speed_10m_max', 'uv_index_max', 'sunrise', 'sunset', 'weather_code',
      ].join(','),
      // 15-minute nowcast for the next few hours. Drives the "rain starting in
      // X min" card. `precipitation` here is the 15-min sum (mm) — normalized to
      // an mm/h rate in normalize() so 1-min and 15-min providers share an axis.
      minutely_15: ['precipitation', 'precipitation_probability'].join(','),
      forecast_minutely_15: '12',
      forecast_days: String(Math.min(16, q.days ?? 7)),
      forecast_hours: String(Math.min(96, q.hours ?? 48)),
      wind_speed_unit: 'kmh',
      precipitation_unit: 'mm',
      temperature_unit: 'celsius',
    });

    const url = `${this.base}/v1/forecast?${sp}`;
    const start = Date.now();
    const ok = await this.callTracked(url);
    const json = (await ok.json()) as OmResponse;
    const took = Date.now() - start;
    this.recordTiming(took);

    return this.normalize(json);
  }

  override async airQuality(q: WeatherQuery): Promise<AirQuality> {
    // Single request fetches both current values + a 24-hour forecast.  The
    // hourly fields cost no extra round-trip — Open-Meteo packs them into the
    // same response when asked.
    const sp = new URLSearchParams({
      latitude: String(q.lat),
      longitude: String(q.lon),
      timezone: 'auto',
      forecast_hours: '24',
      current: [
        'european_aqi', 'us_aqi',
        'pm10', 'pm2_5', 'carbon_monoxide',
        'nitrogen_dioxide', 'sulphur_dioxide', 'ozone',
        'alder_pollen', 'birch_pollen', 'grass_pollen',
        'mugwort_pollen', 'olive_pollen', 'ragweed_pollen',
      ].join(','),
      hourly: ['european_aqi', 'pm2_5', 'pm10'].join(','),
    });
    const url = `${this.aqBase}/v1/air-quality?${sp}`;
    const start = Date.now();
    const res = await this.callTracked(url);
    const j = (await res.json()) as {
      current: Record<string, number | string | null>;
      hourly?: {
        time?: string[];
        european_aqi?: (number | null)[];
        pm2_5?: (number | null)[];
        pm10?: (number | null)[];
      };
    };
    this.recordTiming(Date.now() - start);

    const c = j.current;
    const aqi = numOr(c['european_aqi'], 0);
    const cat = euAqiCategory(aqi);
    const tree = maxOrNull(c['alder_pollen'], c['birch_pollen'], c['olive_pollen']);
    const weed = maxOrNull(c['mugwort_pollen'], c['ragweed_pollen']);
    const grass = nNull(c['grass_pollen']);

    // Stitch the hourly arrays together. Open-Meteo returns aligned arrays
    // (same length, same `time[]` index) but we still guard against partial
    // payloads.
    const hourly = (() => {
      const t = j.hourly?.time;
      if (!t || t.length === 0) return null;
      return t.map((time, i) => ({
        time: new Date(time).toISOString(),
        aqi: nNull(j.hourly?.european_aqi?.[i]),
        pm25: nNull(j.hourly?.pm2_5?.[i]),
        pm10: nNull(j.hourly?.pm10?.[i]),
      }));
    })();

    return {
      observedAt: new Date(String(c['time'] ?? new Date().toISOString())).toISOString(),
      aqi,
      aqiScale: 'eu-eaqi',
      category: cat,
      pm25: nNull(c['pm2_5']),
      pm10: nNull(c['pm10']),
      o3: nNull(c['ozone']),
      no2: nNull(c['nitrogen_dioxide']),
      so2: nNull(c['sulphur_dioxide']),
      co: nNull(c['carbon_monoxide']),
      pollen: grass != null || tree != null || weed != null
        ? { grass, tree, weed }
        : null,
      hourly,
    };
  }

  // ---- helpers ----
  private async callTracked(url: string): Promise<Response> {
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(5000) });
      this.errorWindow.push({ at: Date.now(), ok: res.ok });
      if (!res.ok) throw new Error(`open-meteo ${res.status}`);
      return res;
    } catch (e) {
      this.errorWindow.push({ at: Date.now(), ok: false });
      throw e;
    }
  }

  private recordTiming(ms: number) {
    this.rolling.push(ms);
    if (this.rolling.length > 100) this.rolling.shift();
  }
  private percentile(arr: number[], p: number) {
    if (arr.length === 0) return 0;
    const sorted = [...arr].sort((a, b) => a - b);
    const idx = Math.floor(((p / 100) * (sorted.length - 1)));
    return sorted[idx] ?? 0;
  }

  private normalize(j: OmResponse): NormalizedWeather {
    const c = j.current;
    const isDay = Boolean(c['is_day']);
    const code = wmoToCondition(Number(c['weather_code']), isDay);
    const dir  = Number(c['wind_direction_10m']);

    const current = {
      observedAt: new Date(c['time'] as string).toISOString(),
      temperature: Number(c['temperature_2m']),
      feelsLike:   Number(c['apparent_temperature']),
      humidity:    Number(c['relative_humidity_2m']),
      pressure:    nNull(c['pressure_msl']),
      dewPoint:    null,
      visibilityKm: nNull(c['visibility']) === null ? null : Number(c['visibility']) / 1000,
      uvIndex:     null,
      cloudCover:  nNull(c['cloud_cover']),
      windSpeed:   nNull(c['wind_speed_10m']),
      windGust:    nNull(c['wind_gusts_10m']),
      windDirection: Number.isFinite(dir) ? { degrees: dir, cardinal: degreesToCardinal(dir) as never } : null,
      precipitationMm: nNull(c['precipitation']),
      snowMm:      nNull(c['snowfall']),
      condition:   code,
      icon:        conditionToIcon[code],
      isDay,
    };

    const hourly = j.hourly.time.map((t, i) => {
      const dayFlag = (j.hourly['is_day']?.[i] ?? 1) === 1;
      const hCode = wmoToCondition(Number(j.hourly['weather_code']?.[i] ?? 0), dayFlag);
      return {
        time: new Date(t).toISOString(),
        temperature: Number(j.hourly['temperature_2m']?.[i] ?? 0),
        feelsLike:   nNull(j.hourly['apparent_temperature']?.[i]),
        precipitationMm: nNull(j.hourly['precipitation']?.[i]),
        precipitationProbability: nNull(j.hourly['precipitation_probability']?.[i]),
        windSpeed: nNull(j.hourly['wind_speed_10m']?.[i]),
        windGust:  nNull(j.hourly['wind_gusts_10m']?.[i]),
        cloudCover: nNull(j.hourly['cloud_cover']?.[i]),
        humidity:   nNull(j.hourly['relative_humidity_2m']?.[i]),
        pressure:   nNull(j.hourly['pressure_msl']?.[i]),
        uvIndex:    nNull(j.hourly['uv_index']?.[i]),
        condition:  hCode,
        icon:       conditionToIcon[hCode],
        isDay:      dayFlag,
      };
    });

    const daily = j.daily.time.map((t, i) => {
      const dCode = wmoToCondition(Number(j.daily['weather_code']?.[i] ?? 0), true);
      const sunrise = j.daily['sunrise']?.[i];
      const sunset  = j.daily['sunset']?.[i];
      return {
        date: t,
        temperatureMin: Number(j.daily['temperature_2m_min']?.[i] ?? 0),
        temperatureMax: Number(j.daily['temperature_2m_max']?.[i] ?? 0),
        precipitationMm: nNull(j.daily['precipitation_sum']?.[i]),
        precipitationProbability: nNull(j.daily['precipitation_probability_max']?.[i]),
        windSpeedMax: nNull(j.daily['wind_speed_10m_max']?.[i]),
        uvIndexMax: nNull(j.daily['uv_index_max']?.[i]),
        sunrise: typeof sunrise === 'string' ? new Date(sunrise).toISOString() : null,
        sunset:  typeof sunset  === 'string' ? new Date(sunset).toISOString()  : null,
        moonPhase: null,
        condition: dCode,
        icon: conditionToIcon[dCode],
        summary: null,
      };
    });

    const minutely = this.normalizeMinutely(j.minutely_15);

    return { current, hourly, daily, minutely };
  }

  /**
   * Build the minute-scale nowcast from Open-Meteo's `minutely_15` block.
   * Open-Meteo returns aligned arrays anchored to quarter-hour boundaries; we
   * drop everything before the current quarter hour and keep the next ~2h so
   * the card has a tight, relevant window. `precipitation` is a 15-min sum (mm)
   * → ×4 yields the mm/h rate the schema expects.
   */
  private normalizeMinutely(
    block: OmResponse['minutely_15'],
  ): { time: string; precipitationMm: number; precipitationProbability: number | null }[] | undefined {
    const times = block?.time;
    if (!times || times.length === 0) return undefined;
    const precip = block?.['precipitation'] ?? [];
    const prob = block?.['precipitation_probability'] ?? [];
    // 5-min slack so we keep the in-progress quarter hour rather than skipping it.
    const cutoff = Date.now() - 5 * 60_000;
    const out: { time: string; precipitationMm: number; precipitationProbability: number | null }[] = [];
    for (let i = 0; i < times.length && out.length < 9; i++) {
      const ms = new Date(times[i]!).getTime();
      if (!Number.isFinite(ms) || ms < cutoff) continue;
      const mm15 = nNull(precip[i]) ?? 0;
      out.push({
        time: new Date(times[i]!).toISOString(),
        precipitationMm: Math.max(0, Math.round(mm15 * 4 * 100) / 100),
        precipitationProbability: nNull(prob[i]),
      });
    }
    return out.length > 0 ? out : undefined;
  }
}

function nNull(v: number | string | null | undefined): number | null {
  if (v == null) return null;
  const n = typeof v === 'number' ? v : Number(v);
  return Number.isFinite(n) ? n : null;
}

function numOr(v: number | string | null | undefined, fallback: number): number {
  const n = nNull(v);
  return n ?? fallback;
}

function maxOrNull(...vs: (number | string | null | undefined)[]): number | null {
  let m: number | null = null;
  for (const v of vs) {
    const n = nNull(v);
    if (n != null) m = m == null ? n : Math.max(m, n);
  }
  return m;
}

/** Map European AQI (0–100+) to the canonical category enum. Boundaries from
 *  https://environment.ec.europa.eu/topics/air/air-quality/index_en.htm */
function euAqiCategory(aqi: number): AirQuality['category'] {
  if (aqi <= 20) return 'good';
  if (aqi <= 40) return 'moderate';
  if (aqi <= 60) return 'unhealthy-sg';
  if (aqi <= 80) return 'unhealthy';
  if (aqi <= 100) return 'very-unhealthy';
  return 'hazardous';
}
