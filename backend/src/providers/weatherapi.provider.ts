import { Injectable } from '@nestjs/common';
import { conditionToIcon, degreesToCardinal, type WeatherConditionCode } from '@weatherlyx/shared';

import {
  WeatherProvider,
  type ProviderCapabilities,
  type CostTier,
  type WeatherQuery,
  type HealthState,
  type NormalizedWeather,
} from './provider.interface.js';

/**
 * WeatherAPI.com adapter (`/v1/forecast.json`).
 *
 * Strong free tier (1M calls/month), AQI included by default, daily forecast
 * up to 14 days. We use it as the primary fallback when Open-Meteo can't serve.
 */
@Injectable()
export class WeatherApiProvider extends WeatherProvider {
  readonly name = 'weatherapi';
  readonly costTier: CostTier = 'low';
  readonly regions = null;
  readonly capabilities: ProviderCapabilities = {
    current: true, hourly: true, daily: true,
    airQuality: true, pollen: false, alerts: true, radar: false, historical: true,
  };

  private readonly key = process.env['WEATHERAPI_KEY'] ?? '';
  private rolling: number[] = [];
  private errorWindow: { at: number; ok: boolean }[] = [];

  async health(): Promise<HealthState> {
    const last5min = this.errorWindow.filter((e) => Date.now() - e.at < 300_000);
    const errs = last5min.filter((e) => !e.ok).length;
    return {
      ok: this.key.length > 0,
      p95Ms: this.percentile(this.rolling, 95),
      errorRate: last5min.length === 0 ? 0 : errs / last5min.length,
    };
  }

  async weather(q: WeatherQuery): Promise<NormalizedWeather> {
    if (!this.key) throw new Error('weatherapi: missing api key');
    const days = Math.min(14, q.days ?? 7);
    const sp = new URLSearchParams({
      key: this.key,
      q: `${q.lat},${q.lon}`,
      days: String(days),
      aqi: 'yes',
      alerts: 'no',
    });
    const start = Date.now();
    const res = await this.callTracked(`https://api.weatherapi.com/v1/forecast.json?${sp}`);
    const j = (await res.json()) as WapiResponse;
    this.recordTiming(Date.now() - start);
    return this.normalize(j);
  }

  private async callTracked(url: string): Promise<Response> {
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(5000) });
      this.errorWindow.push({ at: Date.now(), ok: res.ok });
      if (!res.ok) throw new Error(`weatherapi ${res.status}`);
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
    const idx = Math.floor((p / 100) * (sorted.length - 1));
    return sorted[idx] ?? 0;
  }

  private normalize(j: WapiResponse): NormalizedWeather {
    const cur = j.current;
    const condition = mapWapiCondition(cur.condition.code, cur.is_day === 1);

    const current = {
      observedAt: new Date(cur.last_updated_epoch * 1000).toISOString(),
      temperature: cur.temp_c,
      feelsLike: cur.feelslike_c,
      humidity: cur.humidity,
      pressure: cur.pressure_mb,
      dewPoint: null,
      visibilityKm: cur.vis_km,
      uvIndex: cur.uv,
      cloudCover: cur.cloud,
      windSpeed: cur.wind_kph,
      windGust: cur.gust_kph,
      windDirection: {
        degrees: cur.wind_degree,
        cardinal: degreesToCardinal(cur.wind_degree) as never,
      },
      precipitationMm: cur.precip_mm,
      snowMm: null,
      condition,
      icon: conditionToIcon[condition],
      isDay: cur.is_day === 1,
    };

    const hourly = (j.forecast?.forecastday ?? [])
      .flatMap((d) => d.hour ?? [])
      .map((h) => {
        const code = mapWapiCondition(h.condition.code, h.is_day === 1);
        return {
          time: new Date(h.time_epoch * 1000).toISOString(),
          temperature: h.temp_c,
          feelsLike: h.feelslike_c,
          precipitationMm: h.precip_mm,
          precipitationProbability: h.chance_of_rain ?? null,
          windSpeed: h.wind_kph,
          windGust: h.gust_kph,
          cloudCover: h.cloud,
          humidity: h.humidity,
          pressure: null,
          uvIndex: h.uv,
          condition: code,
          icon: conditionToIcon[code],
          isDay: h.is_day === 1,
        };
      });

    const daily = (j.forecast?.forecastday ?? []).map((d) => {
      const code = mapWapiCondition(d.day.condition.code, true);
      return {
        date: d.date,
        temperatureMin: d.day.mintemp_c,
        temperatureMax: d.day.maxtemp_c,
        precipitationMm: d.day.totalprecip_mm,
        precipitationProbability: d.day.daily_chance_of_rain ?? null,
        windSpeedMax: d.day.maxwind_kph,
        uvIndexMax: d.day.uv,
        sunrise: parseLocalTime(d.date, d.astro.sunrise),
        sunset:  parseLocalTime(d.date, d.astro.sunset),
        moonPhase: parseMoonPhase(d.astro.moon_phase),
        condition: code,
        icon: conditionToIcon[code],
        summary: null,
      };
    });

    return { current, hourly, daily };
  }
}

/** WeatherAPI condition code → canonical. Covers everything reachable from the API. */
function mapWapiCondition(code: number, isDay: boolean): WeatherConditionCode {
  if (code === 1000) return isDay ? 'clear-day' : 'clear-night';
  if (code === 1003) return isDay ? 'partly-cloudy-day' : 'partly-cloudy-night';
  if (code === 1006) return 'cloudy';
  if (code === 1009) return 'overcast';
  if (code === 1030 || code === 1135 || code === 1147) return 'fog';
  if ([1063, 1150, 1153, 1180, 1183, 1186, 1189].includes(code)) return 'drizzle';
  if ([1192, 1195, 1240, 1243].includes(code)) return 'heavy-rain';
  if ([1198, 1201, 1066, 1069, 1072, 1168, 1171, 1204, 1207, 1237].includes(code)) return 'sleet';
  if ([1210, 1213, 1216, 1219, 1255, 1258].includes(code)) return 'snow';
  if ([1222, 1225, 1117, 1114, 1261, 1264].includes(code)) return 'heavy-snow';
  if ([1087, 1273, 1276].includes(code)) return 'thunderstorm';
  if ([1279, 1282].includes(code)) return 'thunderstorm-rain';
  return 'rain';
}

function parseLocalTime(date: string, hhmm: string): string | null {
  const m = /(\d{1,2}):(\d{2})\s*(AM|PM)?/i.exec(hhmm);
  if (!m) return null;
  let h = Number(m[1]);
  const min = Number(m[2]);
  const ampm = m[3]?.toUpperCase();
  if (ampm === 'PM' && h < 12) h += 12;
  if (ampm === 'AM' && h === 12) h = 0;
  return `${date}T${String(h).padStart(2, '0')}:${String(min).padStart(2, '0')}:00Z`;
}

function parseMoonPhase(label: string): number | null {
  const table: Record<string, number> = {
    'New Moon': 0,
    'Waxing Crescent': 0.125,
    'First Quarter': 0.25,
    'Waxing Gibbous': 0.375,
    'Full Moon': 0.5,
    'Waning Gibbous': 0.625,
    'Last Quarter': 0.75,
    'Waning Crescent': 0.875,
  };
  return table[label] ?? null;
}

interface WapiResponse {
  current: {
    last_updated_epoch: number;
    temp_c: number; feelslike_c: number; humidity: number; pressure_mb: number;
    vis_km: number; uv: number; cloud: number;
    wind_kph: number; gust_kph: number; wind_degree: number;
    precip_mm: number; is_day: 0 | 1;
    condition: { code: number };
  };
  forecast?: {
    forecastday: Array<{
      date: string;
      day: {
        mintemp_c: number; maxtemp_c: number; totalprecip_mm: number;
        daily_chance_of_rain?: number; maxwind_kph: number; uv: number;
        condition: { code: number };
      };
      astro: { sunrise: string; sunset: string; moon_phase: string };
      hour: Array<{
        time_epoch: number; temp_c: number; feelslike_c: number;
        precip_mm: number; chance_of_rain?: number;
        wind_kph: number; gust_kph: number; cloud: number; humidity: number;
        uv: number; is_day: 0 | 1;
        condition: { code: number };
        time: string;
      }>;
    }>;
  };
}
