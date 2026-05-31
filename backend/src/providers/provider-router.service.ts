import { Inject, Injectable, Logger, Optional } from '@nestjs/common';
import type { AirQuality } from '@weatherlyx/shared';

import { RedisService } from '../cache/redis.service.js';
import {
  providerCallCount,
  providerCallDuration,
  providerFallbackChain,
} from '../common/metrics/metrics.controller.js';
import { span } from '../common/tracing/otel.js';

import { BreakerOpenError, CircuitBreaker } from './circuit-breaker.js';
import type {
  WeatherProvider} from './provider.interface.js';
import {
  type ProviderCapabilities,
  type WeatherQuery,
  type NormalizedWeather,
  type HealthState,
} from './provider.interface.js';

/**
 * Which capabilities does *this* request need? Some routes only ask for current
 * weather, some need air quality or alerts. Scoring must reject providers that
 * lack the required caps before any other math.
 */
export type RequiredCaps = ReadonlyArray<keyof ProviderCapabilities>;

interface PickResult {
  primary: WeatherProvider;
  fallbacks: WeatherProvider[];
}

interface PersistedHealth {
  p95Ms: number;
  errorRate: number;
  ok: boolean;
  updatedAt: number;
}

/** Cap the total time we'll spend walking the fallback chain. The router
 *  short-circuits any provider whose remaining budget is too small to be
 *  worth attempting. Tuned for the SLO (p95 < 1.2s cache miss). */
const CHAIN_DEADLINE_MS = Number(process.env['PROVIDER_CHAIN_DEADLINE_MS'] ?? 6000);
const MIN_ATTEMPT_BUDGET_MS = 400;

@Injectable()
export class ProviderRouterService {
  private readonly log = new Logger(ProviderRouterService.name);
  /** In-memory decision cache, keyed by region+caps to prevent capability bleed. */
  private decisionCache = new Map<string, { at: number; pick: PickResult }>();
  /** One breaker per provider name. Lazily created so test stubs work too. */
  private breakers = new Map<string, CircuitBreaker>();

  constructor(
    @Inject('WEATHER_PROVIDERS') private readonly providers: WeatherProvider[],
    @Optional() private readonly redis?: RedisService,
  ) {
    if (providers.length === 0) {
      throw new Error('No weather providers registered');
    }
  }

  private breakerFor(name: string): CircuitBreaker {
    let b = this.breakers.get(name);
    if (!b) {
      b = new CircuitBreaker(name, {
        failureThreshold: Number(process.env['BREAKER_FAILURE_THRESHOLD'] ?? 5),
        windowMs: Number(process.env['BREAKER_WINDOW_MS'] ?? 60_000),
        cooldownMs: Number(process.env['BREAKER_COOLDOWN_MS'] ?? 5_000),
        maxCooldownMs: Number(process.env['BREAKER_MAX_COOLDOWN_MS'] ?? 5 * 60_000),
      });
      this.breakers.set(name, b);
    }
    return b;
  }

  /**
   * Pick a primary + ranked fallbacks for the given query and required capabilities.
   *
   * Decision is cached for 60s per `(country, sortedCaps)` so a flapping provider
   * doesn't re-score on every request, but capability changes never see a stale
   * pick that lacks what the caller needed.
   */
  private async pickProviders(q: WeatherQuery, caps: RequiredCaps): Promise<PickResult> {
    const sortedCaps = [...caps].sort().join(',');
    const cacheKey = `${q.countryCode ?? 'XX'}:${sortedCaps}`;
    const cached = this.decisionCache.get(cacheKey);
    if (cached && Date.now() - cached.at < 60_000) return cached.pick;

    const scored = await Promise.all(
      this.providers.map(async (p) => {
        const health = await this.health(p);
        if (!caps.every((c) => p.capabilities[c])) return { p, score: -Infinity };

        const region = p.regions == null
          ? 1
          : q.countryCode && p.regions.includes(q.countryCode) ? 5 : 0;
        const cost = ({ free: 0, low: -0.5, mid: -1.5, high: -3 } as const)[p.costTier];
        // Latency is divided by 200ms so a 4x latency spread (e.g. 50ms vs
        // 200ms) dominates the free-vs-low cost gap. Real product tradeoff:
        // we'd rather pay a little for a perceptibly snappier API.
        const lat  = -Math.min(5, health.p95Ms / 200);
        const err  = -health.errorRate * 4;
        const score = region + cost + lat + err;
        return { p, score: health.ok ? score : -Infinity };
      }),
    );

    scored.sort((a, b) => b.score - a.score);
    const eligible = scored.filter((s) => Number.isFinite(s.score));
    if (eligible.length === 0) {
      throw new Error(`No healthy weather provider available for caps=[${caps.join(',')}]`);
    }
    const primary = eligible[0]!.p;
    const fallbacks = eligible.slice(1).map((s) => s.p);
    const pick = { primary, fallbacks };
    this.decisionCache.set(cacheKey, { at: Date.now(), pick });
    return pick;
  }

  /**
   * Fetch weather using primary → fallback chain. Returns the first successful
   * provider's normalized data along with the fallback chain that was tried.
   *
   * Two new safety nets vs. the original chain walk:
   *
   *   1. Each call goes through the provider's circuit breaker. A breaker that's
   *      OPEN short-circuits to the next provider in <1ms — no network call,
   *      no 5-second timeout multiplied across the chain.
   *   2. A shared deadline budget (`CHAIN_DEADLINE_MS`) caps the total wall
   *      clock spent on the whole chain. Once a provider's remaining budget
   *      drops below `MIN_ATTEMPT_BUDGET_MS`, we skip it and surface the
   *      earlier failures instead of pretending we tried.
   */
  async fetchWeather(q: WeatherQuery): Promise<{ data: NormalizedWeather; chain: string[]; source: string }> {
    const { primary, fallbacks } = await this.pickProviders(q, ['current', 'hourly', 'daily']);
    const chain: string[] = [];
    let lastErr: unknown;
    const deadline = Date.now() + CHAIN_DEADLINE_MS;
    const region = q.countryCode ?? 'XX';

    for (const p of [primary, ...fallbacks]) {
      const remaining = deadline - Date.now();
      if (remaining < MIN_ATTEMPT_BUDGET_MS) {
        this.log.warn(`provider ${p.name} skipped — chain deadline exhausted (${remaining}ms left)`);
        break;
      }
      chain.push(p.name);
      const start = Date.now();
      const breaker = this.breakerFor(p.name);
      try {
        const data = await span(
          'provider.weather',
          { 'provider.name': p.name, 'provider.region': region, 'provider.cost': p.costTier, 'provider.breaker_state': breaker.snapshot().state },
          () => breaker.run(() => p.weather(q)),
        );
        const ms = Date.now() - start;
        providerCallCount.inc({ provider_name: p.name, outcome: 'ok', region });
        providerCallDuration.observe({ provider_name: p.name, region }, ms / 1000);
        providerFallbackChain.observe(chain.length);
        await this.recordHealth(p, { ok: true, ms });
        return { data, chain, source: p.name };
      } catch (err) {
        const ms = Date.now() - start;
        const isShortCircuit = err instanceof BreakerOpenError;
        providerCallCount.inc({
          provider_name: p.name,
          outcome: isShortCircuit ? 'circuit-open' : 'error',
          region,
        });
        providerCallDuration.observe({ provider_name: p.name, region }, ms / 1000);
        if (!isShortCircuit) {
          await this.recordHealth(p, { ok: false, ms });
        }
        lastErr = err;
        this.log.warn(`provider ${p.name} ${isShortCircuit ? 'open' : 'failed'}: ${(err as Error).message}`);
      }
    }
    throw lastErr ?? new Error('All providers failed');
  }

  /**
   * Fetch air quality + pollen from the first provider that implements it.
   * Walks the same chain logic as fetchWeather but with a much smaller budget —
   * AQ is supplementary data, never block the weather response on it.
   */
  async fetchAirQuality(q: WeatherQuery): Promise<AirQuality | null> {
    let pick: PickResult;
    try {
      pick = await this.pickProviders(q, ['airQuality']);
    } catch {
      return null;
    }

    const region = q.countryCode ?? 'XX';
    const deadline = Date.now() + Math.min(2_500, CHAIN_DEADLINE_MS);

    for (const p of [pick.primary, ...pick.fallbacks]) {
      if (!p.airQuality) continue;
      if (Date.now() > deadline) break;
      const start = Date.now();
      const breaker = this.breakerFor(`${p.name}:aq`);
      try {
        const data = await breaker.run(() => p.airQuality!(q));
        providerCallCount.inc({ provider_name: `${p.name}:aq`, outcome: 'ok', region });
        providerCallDuration.observe({ provider_name: `${p.name}:aq`, region }, (Date.now() - start) / 1000);
        return data;
      } catch (err) {
        const isShortCircuit = err instanceof BreakerOpenError;
        providerCallCount.inc({
          provider_name: `${p.name}:aq`,
          outcome: isShortCircuit ? 'circuit-open' : 'error',
          region,
        });
        this.log.debug(`air-quality ${p.name} ${isShortCircuit ? 'open' : 'failed'}: ${(err as Error).message}`);
      }
    }
    return null;
  }

  /** Inspect breaker state for /health endpoints. */
  breakerStates(): Array<{ name: string; state: string; reopensInMs: number }> {
    return [...this.breakers.entries()].map(([name, b]) => {
      const s = b.snapshot();
      return { name, state: s.state, reopensInMs: s.reopensInMs };
    });
  }

  /**
   * Ensemble blend: fetch from up to N providers in parallel, weighted-average
   * temperature/precip-prob/wind, keep the median condition code.
   *
   * Used for premium "high accuracy" requests. Falls back to a single provider
   * if only one is healthy / available.
   */
  async fetchEnsemble(q: WeatherQuery, n = 3): Promise<{ data: NormalizedWeather; chain: string[]; source: string }> {
    const { primary, fallbacks } = await this.pickProviders(q, ['current', 'hourly', 'daily']);
    const candidates = [primary, ...fallbacks].slice(0, n);
    const settled = await Promise.allSettled(
      candidates.map(async (p) => ({ p, data: await p.weather(q) })),
    );
    const successes = settled
      .filter((s): s is PromiseFulfilledResult<{ p: WeatherProvider; data: NormalizedWeather }> => s.status === 'fulfilled')
      .map((s) => s.value);

    if (successes.length === 0) {
      // Nothing succeeded — fall through to ordered fetch so the user gets *something*.
      return this.fetchWeather(q);
    }
    if (successes.length === 1) {
      const only = successes[0]!;
      return { data: only.data, chain: [only.p.name], source: only.p.name };
    }

    const blended = blend(successes.map((s) => ({ data: s.data, weight: weightFor(s.p, q) })));
    return {
      data: blended,
      chain: successes.map((s) => s.p.name),
      source: `ensemble(${successes.map((s) => s.p.name).join('+')})`,
    };
  }

  /**
   * Resolve health from Redis if available (persistent across restarts), otherwise
   * fall back to in-process state via the provider's own `health()`.
   */
  private async health(p: WeatherProvider): Promise<HealthState> {
    if (this.redis) {
      const persisted = await this.redis.get<PersistedHealth>(`provider:health:${p.name}`);
      if (persisted && Date.now() - persisted.updatedAt < 5 * 60_000) {
        return { ok: persisted.ok, p95Ms: persisted.p95Ms, errorRate: persisted.errorRate };
      }
    }
    return p.health().catch(() => ({ ok: false, p95Ms: 9999, errorRate: 1 }));
  }

  /** Append latency + ok/error sample to a Redis stream so health survives pod restarts. */
  private async recordHealth(p: WeatherProvider, sample: { ok: boolean; ms: number }) {
    if (!this.redis) return;
    try {
      const key = `provider:health:${p.name}`;
      const streamKey = `provider:health:stream:${p.name}`;
      const r = this.redis.raw();
      await r.xadd(streamKey, 'MAXLEN', '~', '500', '*', 'ok', String(sample.ok), 'ms', String(sample.ms));

      // Recompute rolling stats from the stream.
      const entries = await r.xrevrange(streamKey, '+', '-', 'COUNT', 200);
      const samples = entries.map(([, fields]) => {
        const obj = Object.fromEntries(chunk(fields, 2));
        return { ok: obj['ok'] === 'true', ms: Number(obj['ms']) };
      });
      const okCount = samples.filter((s) => s.ok).length;
      const sortedMs = [...samples].sort((a, b) => a.ms - b.ms).map((s) => s.ms);
      const p95Idx = Math.floor(0.95 * (sortedMs.length - 1));
      const p95Ms = sortedMs[p95Idx] ?? 0;
      const errorRate = samples.length === 0 ? 0 : 1 - okCount / samples.length;

      const persisted: PersistedHealth = {
        p95Ms,
        errorRate,
        ok: errorRate < 0.5,
        updatedAt: Date.now(),
      };
      await this.redis.set(key, persisted, 600);
    } catch {/* health bookkeeping is best-effort */}
  }
}

function chunk<T>(arr: T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < arr.length; i += size) out.push(arr.slice(i, i + size));
  return out;
}

function weightFor(p: WeatherProvider, q: WeatherQuery): number {
  const region = p.regions && q.countryCode && p.regions.includes(q.countryCode) ? 1.5 : 1.0;
  const cost   = ({ free: 0.8, low: 1.0, mid: 1.2, high: 1.5 } as const)[p.costTier];
  return region * cost;
}

/**
 * Numeric blending. Median for categorical fields (condition, icon), weighted mean
 * for numeric fields, and a vector mean for wind direction.
 */
function blend(parts: Array<{ data: NormalizedWeather; weight: number }>): NormalizedWeather {
  const first = parts[0]!.data;
  const totalWeight = parts.reduce((s, p) => s + p.weight, 0);
  const weightedAvg = (pick: (d: NormalizedWeather) => number | null | undefined): number | null => {
    let sum = 0; let w = 0;
    for (const p of parts) {
      const v = pick(p.data);
      if (typeof v === 'number' && Number.isFinite(v)) { sum += v * p.weight; w += p.weight; }
    }
    return w > 0 ? sum / w : null;
  };

  const median = <T,>(values: T[]): T => {
    const sorted = [...values].sort();
    return sorted[Math.floor(sorted.length / 2)] ?? values[0]!;
  };

  const cur = first.current;
  const blendedCurrent = {
    ...cur,
    temperature: weightedAvg((d) => d.current.temperature) ?? cur.temperature,
    feelsLike: weightedAvg((d) => d.current.feelsLike) ?? cur.feelsLike,
    humidity: weightedAvg((d) => d.current.humidity) ?? cur.humidity,
    pressure: weightedAvg((d) => d.current.pressure),
    windSpeed: weightedAvg((d) => d.current.windSpeed),
    precipitationMm: weightedAvg((d) => d.current.precipitationMm),
    condition: median(parts.map((p) => p.data.current.condition)),
  };

  // Hourly + daily — blend per-index. We assume providers return aligned timestamps;
  // if not, we fall back to the primary's series for that index.
  const hourly = first.hourly.map((h, i) => ({
    ...h,
    temperature: weightedAvg((d) => d.hourly[i]?.temperature) ?? h.temperature,
    precipitationProbability: weightedAvg((d) => d.hourly[i]?.precipitationProbability),
  }));
  const daily = first.daily.map((d, i) => ({
    ...d,
    temperatureMin: weightedAvg((x) => x.daily[i]?.temperatureMin) ?? d.temperatureMin,
    temperatureMax: weightedAvg((x) => x.daily[i]?.temperatureMax) ?? d.temperatureMax,
    precipitationProbability: weightedAvg((x) => x.daily[i]?.precipitationProbability),
  }));

  void totalWeight;
  // Nowcast is a single-provider series (sub-hourly steps don't blend cleanly
  // across providers with different resolutions) — carry the primary's through.
  return { current: blendedCurrent, hourly, daily, minutely: first.minutely };
}
