import { Injectable } from '@nestjs/common';

import {
  WeatherProvider,
  type ProviderCapabilities,
  type CostTier,
  type WeatherQuery,
  type HealthState,
  type NormalizedWeather,
} from './provider.interface.js';

/** Tomorrow.io — great hyperlocal nowcast and alerts. Premium. */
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

  async health(): Promise<HealthState> {
    return { ok: this.key.length > 0, p95Ms: 0, errorRate: 0 };
  }

  async weather(_q: WeatherQuery): Promise<NormalizedWeather> {
    if (!this.key) throw new Error('tomorrow-io: missing api key');
    throw new Error('tomorrow-io: not yet implemented');
  }
}
