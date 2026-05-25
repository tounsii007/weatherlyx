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
 * Meteomatics — premium commercial API with Basic auth.
 *
 * High-accuracy ensemble blending across many models. Used for paying users
 * and the historical-weather endpoint. Free tier is generous enough for dev,
 * but production traffic requires a contract.
 *
 * Query model: comma-separated parameter list against an explicit
 * start/end/step time grid. We hit `/now,now+{days}d:PT1H/{params}/{lat,lon}/json`
 * and translate the parallel arrays back into our normalized rows.
 */
@Injectable()
export class MeteomaticsProvider extends WeatherProvider {
  readonly name = 'meteomatics';
  readonly costTier: CostTier = 'high';
  readonly regions = null;
  readonly capabilities: ProviderCapabilities = {
    current: true, hourly: true, daily: true,
    airQuality: false, pollen: false, alerts: false, radar: false, historical: true,
  };

  private readonly user = process.env['METEOMATICS_USER'] ?? '';
  private readonly pass = process.env['METEOMATICS_PASS'] ?? '';
  private readonly base = process.env['METEOMATICS_BASE'] ?? 'https://api.meteomatics.com';
  private rolling: number[] = [];
  private errorWindow: { at: number; ok: boolean }[] = [];

  async health(): Promise<HealthState> {
    const last5min = this.errorWindow.filter((e) => Date.now() - e.at < 300_000);
    const errs = last5min.filter((e) => !e.ok).length;
    return {
      ok: this.user.length > 0 && this.pass.length > 0,
      p95Ms: this.percentile(this.rolling, 95),
      errorRate: last5min.length === 0 ? 0 : errs / last5min.length,
    };
  }

  async weather(q: WeatherQuery): Promise<NormalizedWeather> {
    if (!this.user || !this.pass) throw new Error('meteomatics: missing credentials');
    const days = Math.min(14, q.days ?? 7);
    const hourlyParams = [
      't_2m:C', 't_apparent:C', 'relative_humidity_2m:p', 'msl_pressure:hPa',
      'wind_speed_10m:kmh', 'wind_gusts_10m_1h:kmh', 'wind_dir_10m:d',
      'total_cloud_cover:p', 'visibility:km', 'uv:idx',
      'precip_1h:mm', 'fresh_snow_1h:cm', 'weather_symbol_1h:idx',
    ];
    const dailyParams = [
      't_min_2m_24h:C', 't_max_2m_24h:C',
      'precip_24h:mm', 'prob_precip_24h:p',
      'wind_gusts_10m_24h:kmh', 'uv:idx',
      'sunrise:sql', 'sunset:sql', 'weather_symbol_24h:idx',
    ];
    const now = new Date();
    const end = new Date(now.getTime() + days * 86400_000);
    const hourlyUrl =
      `${this.base}/${now.toISOString()}--${end.toISOString()}:PT1H/${hourlyParams.join(',')}/${q.lat},${q.lon}/json`;
    const dailyUrl =
      `${this.base}/${now.toISOString()}--${end.toISOString()}:P1D/${dailyParams.join(',')}/${q.lat},${q.lon}/json`;

    const start = Date.now();
    const [hourlyRes, dailyRes] = await Promise.all([
      this.callTracked(hourlyUrl),
      this.callTracked(dailyUrl),
    ]);
    const [hourlyJson, dailyJson] = await Promise.all([
      hourlyRes.json() as Promise<MmResponse>,
      dailyRes.json() as Promise<MmResponse>,
    ]);
    this.recordTiming(Date.now() - start);

    return this.normalize(hourlyJson, dailyJson);
  }

  private async callTracked(url: string): Promise<Response> {
    const auth = Buffer.from(`${this.user}:${this.pass}`).toString('base64');
    try {
      const res = await fetch(url, {
        headers: { authorization: `Basic ${auth}`, accept: 'application/json' },
        signal: AbortSignal.timeout(6000),
      });
      this.errorWindow.push({ at: Date.now(), ok: res.ok });
      if (!res.ok) throw new Error(`meteomatics ${res.status}`);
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

  private normalize(h: MmResponse, d: MmResponse): NormalizedWeather {
    const hSeries = indexByParameter(h);
    const dSeries = indexByParameter(d);

    const times = hSeries['t_2m:C']?.map((p) => p.date) ?? [];
    const sample = (key: string, i: number): number | null => {
      const v = hSeries[key]?.[i]?.value;
      return typeof v === 'number' ? v : null;
    };
    const dSample = (key: string, i: number): number | null => {
      const v = dSeries[key]?.[i]?.value;
      return typeof v === 'number' ? v : null;
    };
    const dStr = (key: string, i: number): string | null => {
      const v = dSeries[key]?.[i]?.value;
      return typeof v === 'string' ? v : null;
    };

    const hourly = times.map((t, i) => {
      const isDay = isLikelyDay(new Date(t));
      const symbol = sample('weather_symbol_1h:idx', i);
      const code = mapMmSymbol(symbol, isDay);
      return {
        time: t,
        temperature: sample('t_2m:C', i) ?? 0,
        feelsLike: sample('t_apparent:C', i),
        precipitationMm: sample('precip_1h:mm', i),
        precipitationProbability: null,
        windSpeed: sample('wind_speed_10m:kmh', i),
        windGust: sample('wind_gusts_10m_1h:kmh', i),
        cloudCover: sample('total_cloud_cover:p', i),
        humidity: sample('relative_humidity_2m:p', i),
        pressure: sample('msl_pressure:hPa', i),
        uvIndex: sample('uv:idx', i),
        condition: code,
        icon: conditionToIcon[code],
        isDay,
      };
    });

    const first = times[0];
    const isDayNow = first ? isLikelyDay(new Date(first)) : true;
    const symbolNow = sample('weather_symbol_1h:idx', 0);
    const condition = mapMmSymbol(symbolNow, isDayNow);
    const windDeg = sample('wind_dir_10m:d', 0);
    const current = {
      observedAt: first ?? new Date().toISOString(),
      temperature: sample('t_2m:C', 0) ?? 0,
      feelsLike: sample('t_apparent:C', 0) ?? sample('t_2m:C', 0) ?? 0,
      humidity: sample('relative_humidity_2m:p', 0) ?? 50,
      pressure: sample('msl_pressure:hPa', 0),
      dewPoint: null,
      visibilityKm: sample('visibility:km', 0),
      uvIndex: sample('uv:idx', 0),
      cloudCover: sample('total_cloud_cover:p', 0),
      windSpeed: sample('wind_speed_10m:kmh', 0),
      windGust: sample('wind_gusts_10m_1h:kmh', 0),
      windDirection: typeof windDeg === 'number'
        ? { degrees: Math.round(windDeg), cardinal: degreesToCardinal(windDeg) as never }
        : null,
      precipitationMm: sample('precip_1h:mm', 0),
      snowMm: ((): number | null => {
        const cm = sample('fresh_snow_1h:cm', 0);
        return typeof cm === 'number' ? cm * 10 : null;
      })(),
      condition,
      icon: conditionToIcon[condition],
      isDay: isDayNow,
    };

    const dTimes = dSeries['t_min_2m_24h:C']?.map((p) => p.date) ?? [];
    const daily = dTimes.map((t, i) => {
      const symbol = dSample('weather_symbol_24h:idx', i);
      const code = mapMmSymbol(symbol, true);
      const prob = dSample('prob_precip_24h:p', i);
      return {
        date: t.slice(0, 10),
        temperatureMin: dSample('t_min_2m_24h:C', i) ?? 0,
        temperatureMax: dSample('t_max_2m_24h:C', i) ?? 0,
        precipitationMm: dSample('precip_24h:mm', i),
        precipitationProbability: typeof prob === 'number' ? Math.round(prob) : null,
        windSpeedMax: dSample('wind_gusts_10m_24h:kmh', i),
        uvIndexMax: dSample('uv:idx', i),
        sunrise: dStr('sunrise:sql', i),
        sunset: dStr('sunset:sql', i),
        moonPhase: null,
        condition: code,
        icon: conditionToIcon[code],
        summary: null,
      };
    });

    return { current, hourly, daily };
  }
}

function indexByParameter(r: MmResponse): Record<string, MmPoint[]> {
  const out: Record<string, MmPoint[]> = {};
  for (const param of r.data ?? []) {
    const series = param.coordinates?.[0]?.dates ?? [];
    out[param.parameter] = series;
  }
  return out;
}

function isLikelyDay(d: Date): boolean {
  const h = d.getUTCHours();
  return h >= 6 && h < 19;
}

/**
 * Meteomatics `weather_symbol` index → canonical condition.
 * Reference: meteomatics.com/en/api/available-parameters/weather-parameter/general-weather-state/
 * Positive ids = day icons, negatives = night icons. Use |id| and map.
 */
function mapMmSymbol(id: number | null, isDay: boolean): WeatherConditionCode {
  if (id == null) return 'unknown';
  const abs = Math.abs(id);
  const night = id < 0 || !isDay;
  switch (abs) {
    case 1:  return night ? 'clear-night' : 'clear-day';
    case 2:  return night ? 'partly-cloudy-night' : 'partly-cloudy-day';
    case 3:  return 'cloudy';
    case 4:  return 'overcast';
    case 5:  return 'rain';
    case 6:  return 'sleet';
    case 7:  return 'snow';
    case 8:  return 'thunderstorm-rain';
    case 9:  return 'fog';
    case 10: return 'drizzle';
    case 11: return 'fog';
    case 12: return 'thunderstorm';
    case 13: return 'heavy-rain';
    case 14: return 'heavy-snow';
    case 15: return 'sleet';
    case 16: return 'thunderstorm-rain';
    default: return 'unknown';
  }
}

interface MmPoint { date: string; value: number | string }
interface MmResponse {
  data: Array<{
    parameter: string;
    coordinates: Array<{ lat: number; lon: number; dates: MmPoint[] }>;
  }>;
}
