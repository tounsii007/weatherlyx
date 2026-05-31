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
 * OpenWeatherMap "One Call 3.0" adapter.
 * Set OPENWEATHERMAP_KEY in env to enable.
 */
@Injectable()
export class OpenWeatherMapProvider extends WeatherProvider {
  readonly name = 'openweathermap';
  readonly costTier: CostTier = 'low';
  readonly regions = null;
  readonly capabilities: ProviderCapabilities = {
    current: true, hourly: true, daily: true,
    airQuality: true, pollen: false, alerts: true, radar: true, historical: false,
  };

  private readonly key = process.env['OPENWEATHERMAP_KEY'] ?? '';

  async health(): Promise<HealthState> {
    return { ok: this.key.length > 0, p95Ms: 0, errorRate: 0 };
  }

  async weather(q: WeatherQuery): Promise<NormalizedWeather> {
    if (!this.key) throw new Error('openweathermap: missing api key');
    const sp = new URLSearchParams({
      lat: String(q.lat), lon: String(q.lon),
      // Keep `minutely` (1-min nowcast); drop `alerts` — we ingest those from
      // NOAA/DWD/Meteoalarm ourselves with richer geometry.
      units: 'metric', exclude: 'alerts',
      appid: this.key,
    });
    const res = await fetch(`https://api.openweathermap.org/data/3.0/onecall?${sp}`, {
      signal: AbortSignal.timeout(5000),
    });
    if (!res.ok) throw new Error(`owm ${res.status}`);
    const j = (await res.json()) as OneCallResponse;

    const isDay = j.current.dt > j.current.sunrise && j.current.dt < j.current.sunset;
    const cur = {
      observedAt: new Date(j.current.dt * 1000).toISOString(),
      temperature: j.current.temp,
      feelsLike: j.current.feels_like,
      humidity: j.current.humidity,
      pressure: j.current.pressure,
      dewPoint: j.current.dew_point,
      visibilityKm: j.current.visibility / 1000,
      uvIndex: j.current.uvi,
      cloudCover: j.current.clouds,
      windSpeed: j.current.wind_speed * 3.6,
      windGust: j.current.wind_gust ? j.current.wind_gust * 3.6 : null,
      windDirection: { degrees: j.current.wind_deg, cardinal: degreesToCardinal(j.current.wind_deg) as never },
      precipitationMm: j.current.rain?.['1h'] ?? null,
      snowMm: j.current.snow?.['1h'] ?? null,
      condition: mapOwmIcon(j.current.weather[0]?.icon ?? '01d'),
      icon: conditionToIcon[mapOwmIcon(j.current.weather[0]?.icon ?? '01d')],
      isDay,
    };

    const hourly = j.hourly.map((h) => ({
      time: new Date(h.dt * 1000).toISOString(),
      temperature: h.temp,
      feelsLike: h.feels_like,
      precipitationMm: h.rain?.['1h'] ?? null,
      precipitationProbability: Math.round((h.pop ?? 0) * 100),
      windSpeed: h.wind_speed * 3.6,
      windGust:  h.wind_gust ? h.wind_gust * 3.6 : null,
      cloudCover: h.clouds,
      humidity: h.humidity,
      pressure: null,
      uvIndex: h.uvi,
      condition: mapOwmIcon(h.weather[0]?.icon ?? '01d'),
      icon: conditionToIcon[mapOwmIcon(h.weather[0]?.icon ?? '01d')],
      isDay: (h.weather[0]?.icon ?? '01d').endsWith('d'),
    }));

    const daily = j.daily.map((d) => ({
      date: new Date(d.dt * 1000).toISOString().slice(0, 10),
      temperatureMin: d.temp.min,
      temperatureMax: d.temp.max,
      precipitationMm: d.rain ?? null,
      precipitationProbability: Math.round((d.pop ?? 0) * 100),
      windSpeedMax: d.wind_speed * 3.6,
      uvIndexMax: d.uvi,
      sunrise: new Date(d.sunrise * 1000).toISOString(),
      sunset:  new Date(d.sunset  * 1000).toISOString(),
      moonPhase: d.moon_phase,
      condition: mapOwmIcon(d.weather[0]?.icon ?? '01d'),
      icon: conditionToIcon[mapOwmIcon(d.weather[0]?.icon ?? '01d')],
      summary: d.summary ?? null,
    }));

    // 1-minute nowcast (60 entries). Downsample to 5-min steps so the payload
    // stays small and aligns visually with Open-Meteo's 15-min cadence. OWM's
    // `precipitation` is mm for that minute → ×60 for the mm/h rate.
    const minutely = (j.minutely ?? [])
      .filter((_, i) => i % 5 === 0)
      .map((m) => ({
        time: new Date(m.dt * 1000).toISOString(),
        precipitationMm: Math.max(0, Math.round((m.precipitation ?? 0) * 60 * 100) / 100),
        precipitationProbability: null,
      }));

    return { current: cur, hourly, daily, minutely: minutely.length > 0 ? minutely : undefined };
  }
}

interface OneCallResponse {
  current: {
    dt: number; sunrise: number; sunset: number; temp: number; feels_like: number;
    pressure: number; humidity: number; dew_point: number; uvi: number; clouds: number;
    visibility: number; wind_speed: number; wind_gust?: number; wind_deg: number;
    weather: { icon: string; description: string }[];
    rain?: Record<string, number>; snow?: Record<string, number>;
  };
  minutely?: Array<{ dt: number; precipitation: number }>;
  hourly: Array<{
    dt: number; temp: number; feels_like: number; humidity: number; clouds: number;
    wind_speed: number; wind_gust?: number; pop?: number; uvi: number;
    weather: { icon: string }[]; rain?: Record<string, number>;
  }>;
  daily: Array<{
    dt: number; sunrise: number; sunset: number; temp: { min: number; max: number };
    pop?: number; rain?: number; wind_speed: number; uvi: number; moon_phase: number;
    weather: { icon: string }[]; summary?: string;
  }>;
}

function mapOwmIcon(icon: string): WeatherConditionCode {
  const day = icon.endsWith('d');
  const base = icon.slice(0, 2);
  switch (base) {
    case '01': return day ? 'clear-day' : 'clear-night';
    case '02': return day ? 'partly-cloudy-day' : 'partly-cloudy-night';
    case '03': return 'cloudy';
    case '04': return 'overcast';
    case '09': return 'drizzle';
    case '10': return 'rain';
    case '11': return 'thunderstorm';
    case '13': return 'snow';
    case '50': return 'fog';
    default:   return 'unknown';
  }
}
