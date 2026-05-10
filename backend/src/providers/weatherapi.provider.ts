import { Injectable } from '@nestjs/common';

import {
  WeatherProvider,
  type ProviderCapabilities,
  type CostTier,
  type WeatherQuery,
  type HealthState,
  type NormalizedWeather,
} from './provider.interface.js';

/**
 * WeatherAPI.com adapter — strong free tier, AQ + alerts + astronomy.
 * Set WEATHERAPI_KEY in env to enable. Stubbed; complete with real call when ready.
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

  async health(): Promise<HealthState> {
    return { ok: this.key.length > 0, p95Ms: 0, errorRate: 0 };
  }

  async weather(_q: WeatherQuery): Promise<NormalizedWeather> {
    if (!this.key) throw new Error('weatherapi: missing api key');
    // TODO: implement using https://api.weatherapi.com/v1/forecast.json
    throw new Error('weatherapi: not yet implemented');
  }
}
