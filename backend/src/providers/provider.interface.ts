import type {
  CurrentWeather, HourlyPoint, DailyPoint, MinutelyPoint, AirQuality, WeatherAlert,
} from '@weatherlyx/shared';

export type CostTier = 'free' | 'low' | 'mid' | 'high';

export interface ProviderCapabilities {
  current: boolean;
  hourly: boolean;
  daily: boolean;
  airQuality: boolean;
  pollen: boolean;
  alerts: boolean;
  radar: boolean;
  historical: boolean;
}

export interface WeatherQuery {
  lat: number;
  lon: number;
  /** ISO 3166-1 alpha-2; helps router pick regional providers */
  countryCode?: string;
  /** Forecast horizon in hours (caller may request fewer than provider supports) */
  hours?: number;
  /** Forecast horizon in days */
  days?: number;
}

export interface HealthState {
  ok: boolean;
  /** rolling p95 of last 100 calls in ms */
  p95Ms: number;
  /** error rate of last 5 minutes (0..1) */
  errorRate: number;
}

export interface NormalizedWeather {
  current: CurrentWeather;
  hourly: HourlyPoint[];
  daily: DailyPoint[];
  /** Minute-scale precipitation nowcast, when the provider supports it.
   *  Optional so adapters that can't deliver it simply omit the field. */
  minutely?: MinutelyPoint[] | undefined;
}

export abstract class WeatherProvider {
  abstract readonly name: string;
  abstract readonly capabilities: ProviderCapabilities;
  abstract readonly costTier: CostTier;
  /** ISO country codes the provider has good data for; null = global */
  abstract readonly regions: string[] | null;

  abstract health(): Promise<HealthState>;
  abstract weather(q: WeatherQuery): Promise<NormalizedWeather>;

  // optional capabilities
  airQuality?(q: WeatherQuery): Promise<AirQuality>;
  alerts?(q: WeatherQuery): Promise<WeatherAlert[]>;
  /** Returns a tile URL template "{base}/{z}/{x}/{y}.png" with auth baked in */
  radarTileUrl?(layer: string): Promise<string>;
}
