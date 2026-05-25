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
 * Tomorrow.io `/v4/timelines` adapter.
 *
 * Strong on hyperlocal nowcast (1-min, 250m grid in supported regions) and
 * pollen + many premium fields. Mid-tier cost — we route to it for premium /
 * ensemble requests.
 */
@Injectable()
export class TomorrowIoProvider extends WeatherProvider {
  readonly name = 'tomorrow-io';
  readonly costTier: CostTier = 'mid';
  readonly regions = null;
  readonly capabilities: ProviderCapabilities = {
    current: true, hourly: true, daily: true,
    airQuality: true, pollen: true, alerts: true, radar: true, historical: true,
  };

  private readonly key = process.env['TOMORROW_IO_KEY'] ?? '';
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
    if (!this.key) throw new Error('tomorrow-io: missing api key');
    const fields = [
      'temperature', 'temperatureApparent', 'humidity', 'pressureSeaLevel',
      'windSpeed', 'windDirection', 'windGust', 'cloudCover', 'visibility',
      'uvIndex', 'precipitationProbability', 'precipitationIntensity',
      'snowAccumulation', 'weatherCode',
    ];
    const sp = new URLSearchParams({
      apikey: this.key,
      location: `${q.lat},${q.lon}`,
      fields: fields.join(','),
      timesteps: '1h,1d',
      units: 'metric',
      endTime: new Date(Date.now() + Math.min(16, q.days ?? 7) * 86400 * 1000).toISOString(),
    });
    const start = Date.now();
    const res = await this.callTracked(`https://api.tomorrow.io/v4/timelines?${sp}`);
    const j = (await res.json()) as TmrwResponse;
    this.recordTiming(Date.now() - start);
    return this.normalize(j);
  }

  private async callTracked(url: string): Promise<Response> {
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(5000) });
      this.errorWindow.push({ at: Date.now(), ok: res.ok });
      if (!res.ok) throw new Error(`tomorrow-io ${res.status}`);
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

  private normalize(j: TmrwResponse): NormalizedWeather {
    const hourlyT = j.data.timelines.find((t) => t.timestep === '1h');
    const dailyT  = j.data.timelines.find((t) => t.timestep === '1d');
    if (!hourlyT || !dailyT) throw new Error('tomorrow-io: missing timeline data');

    const firstHour = hourlyT.intervals[0];
    if (!firstHour) throw new Error('tomorrow-io: empty hourly timeline');

    const isDay = isLikelyDay(new Date(firstHour.startTime));
    const condition = mapTmrwCondition(firstHour.values.weatherCode, isDay);

    const current = {
      observedAt: firstHour.startTime,
      temperature: firstHour.values.temperature,
      feelsLike: firstHour.values.temperatureApparent ?? firstHour.values.temperature,
      humidity: firstHour.values.humidity ?? 50,
      pressure: firstHour.values.pressureSeaLevel ?? null,
      dewPoint: null,
      visibilityKm: firstHour.values.visibility ?? null,
      uvIndex: firstHour.values.uvIndex ?? null,
      cloudCover: firstHour.values.cloudCover ?? null,
      windSpeed: kmh(firstHour.values.windSpeed),
      windGust: kmh(firstHour.values.windGust),
      windDirection: typeof firstHour.values.windDirection === 'number'
        ? { degrees: Math.round(firstHour.values.windDirection), cardinal: degreesToCardinal(firstHour.values.windDirection) as never }
        : null,
      precipitationMm: firstHour.values.precipitationIntensity ?? null,
      snowMm: firstHour.values.snowAccumulation ?? null,
      condition,
      icon: conditionToIcon[condition],
      isDay,
    };

    const hourly = hourlyT.intervals.map((it) => {
      const d = isLikelyDay(new Date(it.startTime));
      const code = mapTmrwCondition(it.values.weatherCode, d);
      return {
        time: it.startTime,
        temperature: it.values.temperature,
        feelsLike: it.values.temperatureApparent ?? null,
        precipitationMm: it.values.precipitationIntensity ?? null,
        precipitationProbability: typeof it.values.precipitationProbability === 'number'
          ? Math.round(it.values.precipitationProbability)
          : null,
        windSpeed: kmh(it.values.windSpeed),
        windGust: kmh(it.values.windGust),
        cloudCover: it.values.cloudCover ?? null,
        humidity: it.values.humidity ?? null,
        pressure: it.values.pressureSeaLevel ?? null,
        uvIndex: it.values.uvIndex ?? null,
        condition: code,
        icon: conditionToIcon[code],
        isDay: d,
      };
    });

    const daily = dailyT.intervals.map((it) => {
      const code = mapTmrwCondition(it.values.weatherCode, true);
      return {
        date: it.startTime.slice(0, 10),
        temperatureMin: it.values.temperatureMin ?? it.values.temperature,
        temperatureMax: it.values.temperatureMax ?? it.values.temperature,
        precipitationMm: it.values.precipitationIntensityAvg ?? it.values.precipitationIntensity ?? null,
        precipitationProbability: typeof it.values.precipitationProbabilityMax === 'number'
          ? Math.round(it.values.precipitationProbabilityMax)
          : null,
        windSpeedMax: kmh(it.values.windSpeedMax ?? it.values.windSpeed),
        uvIndexMax: it.values.uvIndexMax ?? it.values.uvIndex ?? null,
        sunrise: it.values.sunriseTime ?? null,
        sunset: it.values.sunsetTime ?? null,
        moonPhase: null,
        condition: code,
        icon: conditionToIcon[code],
        summary: null,
      };
    });

    return { current, hourly, daily };
  }
}

function kmh(msOrNull: number | null | undefined): number | null {
  return typeof msOrNull === 'number' ? msOrNull * 3.6 : null;
}

function isLikelyDay(d: Date): boolean {
  const hour = d.getUTCHours();
  return hour >= 6 && hour < 19;
}

/** Tomorrow.io weather codes — docs.tomorrow.io/reference/data-layers-weather-codes */
function mapTmrwCondition(code: number | null | undefined, isDay: boolean): WeatherConditionCode {
  if (code == null) return 'unknown';
  if (code === 1000) return isDay ? 'clear-day' : 'clear-night';
  if (code === 1100 || code === 1101) return isDay ? 'partly-cloudy-day' : 'partly-cloudy-night';
  if (code === 1102) return 'cloudy';
  if (code === 1001) return 'overcast';
  if (code === 2000 || code === 2100) return 'fog';
  if (code === 4000) return 'drizzle';
  if (code === 4001 || code === 4200) return 'rain';
  if (code === 4201) return 'heavy-rain';
  if (code === 5001 || code === 5100) return 'snow';
  if (code === 5000 || code === 5101) return 'heavy-snow';
  if (code === 6000 || code === 6001 || code === 6200 || code === 6201) return 'sleet';
  if (code === 7000 || code === 7101 || code === 7102) return 'sleet';
  if (code === 8000) return 'thunderstorm';
  return 'unknown';
}

interface TmrwInterval {
  startTime: string;
  values: {
    temperature: number;
    temperatureMin?: number;
    temperatureMax?: number;
    temperatureApparent?: number;
    humidity?: number;
    pressureSeaLevel?: number;
    visibility?: number;
    uvIndex?: number;
    uvIndexMax?: number;
    cloudCover?: number;
    windSpeed?: number;
    windSpeedMax?: number;
    windDirection?: number;
    windGust?: number;
    precipitationProbability?: number;
    precipitationProbabilityMax?: number;
    precipitationIntensity?: number;
    precipitationIntensityAvg?: number;
    snowAccumulation?: number;
    weatherCode?: number;
    sunriseTime?: string;
    sunsetTime?: string;
  };
}
interface TmrwResponse {
  data: { timelines: Array<{ timestep: string; intervals: TmrwInterval[] }> };
}
