import { Controller, Get, Header, Headers, ForbiddenException } from '@nestjs/common';
import { ApiExcludeController } from '@nestjs/swagger';
import { Counter, Histogram, Registry, collectDefaultMetrics } from 'prom-client';

/**
 * Prometheus scrape endpoint.
 *
 * Mounted under /v1/metrics to ride the same auth/rate-limit machinery as the
 * rest of the API. Protected with an optional bearer token (PROMETHEUS_METRICS_TOKEN)
 * so accidental public exposure can't drain our histogram buckets via cardinality
 * blow-up.
 */
const registry = new Registry();
collectDefaultMetrics({ register: registry });

export const httpDuration = new Histogram({
  name: 'http_request_duration_seconds',
  help: 'HTTP request duration in seconds',
  labelNames: ['method', 'route', 'status_code'] as const,
  buckets: [0.05, 0.1, 0.25, 0.5, 1, 2.5, 5, 10],
  registers: [registry],
});

export const providerCallCount = new Counter({
  name: 'provider_weather_count',
  help: 'Provider weather calls (success or failure)',
  labelNames: ['provider_name', 'outcome', 'region'] as const,
  registers: [registry],
});

export const providerCallDuration = new Histogram({
  name: 'provider_weather_duration',
  help: 'Provider weather call latency',
  labelNames: ['provider_name', 'region'] as const,
  buckets: [0.1, 0.25, 0.5, 1, 2.5, 5],
  registers: [registry],
});

export const providerFallbackChain = new Histogram({
  name: 'provider_fallback_chain_length',
  help: 'Number of providers tried before success',
  buckets: [1, 2, 3, 4, 5, 6],
  registers: [registry],
});

export const aiCacheHits = new Counter({
  name: 'ai_cache_hits_total', help: 'AI summary cache hits', registers: [registry],
});
export const aiCacheMisses = new Counter({
  name: 'ai_cache_misses_total', help: 'AI summary cache misses', registers: [registry],
});

@ApiExcludeController()
@Controller('metrics')
export class MetricsController {
  @Get()
  @Header('content-type', registry.contentType)
  async metrics(@Headers('authorization') auth?: string): Promise<string> {
    const expected = process.env.PROMETHEUS_METRICS_TOKEN;
    if (expected) {
      const presented = auth?.startsWith('Bearer ') ? auth.slice('Bearer '.length) : '';
      if (presented !== expected) throw new ForbiddenException();
    }
    return registry.metrics();
  }
}

export { registry as metricsRegistry };
