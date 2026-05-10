import { Injectable } from '@nestjs/common';

import {
  WeatherProvider,
  type ProviderCapabilities,
  type CostTier,
  type WeatherQuery,
  type HealthState,
  type NormalizedWeather,
} from './provider.interface.js';

/** Meteomatics — high accuracy commercial, Basic auth. Premium tier. */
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

  async health(): Promise<HealthState> {
    return { ok: this.user.length > 0 && this.pass.length > 0, p95Ms: 0, errorRate: 0 };
  }

  async weather(_q: WeatherQuery): Promise<NormalizedWeather> {
    if (!this.user || !this.pass) throw new Error('meteomatics: missing credentials');
    throw new Error('meteomatics: not yet implemented');
  }
}
