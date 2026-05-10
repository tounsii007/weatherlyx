import { Inject, Injectable, Logger } from '@nestjs/common';

import {
  WeatherProvider,
  type WeatherQuery,
  type NormalizedWeather,
} from './provider.interface.js';

interface PickResult {
  primary: WeatherProvider;
  fallbacks: WeatherProvider[];
}

@Injectable()
export class ProviderRouterService {
  private readonly log = new Logger(ProviderRouterService.name);
  private decisionCache = new Map<string, { at: number; pick: PickResult }>();

  constructor(@Inject('WEATHER_PROVIDERS') private readonly providers: WeatherProvider[]) {
    if (providers.length === 0) {
      throw new Error('No weather providers registered');
    }
  }

  /**
   * Score providers by region match, capability, cost, latency, error rate. Cache for 60s.
   */
  private async pickProviders(q: WeatherQuery): Promise<PickResult> {
    const cacheKey = `${q.countryCode ?? 'XX'}:wx`;
    const cached = this.decisionCache.get(cacheKey);
    if (cached && Date.now() - cached.at < 60_000) return cached.pick;

    const scored = await Promise.all(
      this.providers.map(async (p) => {
        const health = await p.health().catch(() => ({ ok: false, p95Ms: 9999, errorRate: 1 }));
        const cap = p.capabilities;
        if (!cap.current || !cap.hourly || !cap.daily) return { p, score: -Infinity };
        const region = p.regions == null
          ? 1
          : q.countryCode && p.regions.includes(q.countryCode) ? 5 : 0;
        const cost = ({ free: 0, low: -0.5, mid: -1.5, high: -3 } as const)[p.costTier];
        const lat  = -Math.min(3, health.p95Ms / 500);
        const err  = -health.errorRate * 4;
        const score = region + cost + lat + err;
        return { p, score: health.ok ? score : -Infinity };
      }),
    );

    scored.sort((a, b) => b.score - a.score);
    const eligible = scored.filter((s) => Number.isFinite(s.score));
    if (eligible.length === 0) {
      throw new Error('No healthy weather provider available');
    }
    const primary = eligible[0]!.p;
    const fallbacks = eligible.slice(1).map((s) => s.p);
    const pick = { primary, fallbacks };
    this.decisionCache.set(cacheKey, { at: Date.now(), pick });
    return pick;
  }

  async fetchWeather(q: WeatherQuery): Promise<{ data: NormalizedWeather; chain: string[]; source: string }> {
    const { primary, fallbacks } = await this.pickProviders(q);
    const chain: string[] = [];
    const tried = [primary, ...fallbacks];
    let lastErr: unknown;

    for (const p of tried) {
      chain.push(p.name);
      try {
        const data = await p.weather(q);
        return { data, chain, source: p.name };
      } catch (err) {
        lastErr = err;
        this.log.warn(`provider ${p.name} failed: ${(err as Error).message}`);
      }
    }
    throw lastErr ?? new Error('All providers failed');
  }
}
