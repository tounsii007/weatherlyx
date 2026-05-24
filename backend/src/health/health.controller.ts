import { Controller, Get, Inject, Optional } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
// HealthCheckService must be a runtime value import — NestJS DI reads the
// constructor's runtime metadata and a type-only import erases to undefined.
import { HealthCheck, HealthCheckService } from '@nestjs/terminus';

import { RedisService } from '../cache/redis.service.js';
import { PgService } from '../db/pg.service.js';
import { ProviderRouterService } from '../providers/provider-router.service.js';
import type { WeatherProvider } from '../providers/provider.interface.js';

@ApiTags('health')
@Controller('health')
export class HealthController {
  constructor(
    private readonly hc: HealthCheckService,
    private readonly redis: RedisService,
    @Inject('WEATHER_PROVIDERS') private readonly providers: WeatherProvider[],
    @Optional() private readonly db?: PgService,
    @Optional() private readonly router?: ProviderRouterService,
  ) {}

  @Get()
  @HealthCheck()
  async check() {
    return this.hc.check([
      async () => {
        const start = Date.now();
        const pong = await this.redis.raw().ping().catch(() => 'ERR');
        return {
          redis: {
            status: pong === 'PONG' ? 'up' : 'down',
            latencyMs: Date.now() - start,
          },
        };
      },
      async () => {
        if (!this.db) return { db: { status: 'up', note: 'no PgService bound' } };
        const start = Date.now();
        try {
          await this.db.query()`SELECT 1`;
          return { db: { status: 'up', latencyMs: Date.now() - start } };
        } catch (e) {
          return { db: { status: 'down', error: (e as Error).message } };
        }
      },
      async () => {
        const states = await Promise.all(
          this.providers.map(async (p) => [p.name, await p.health().catch(() => ({ ok: false }))] as const),
        );
        const detail: Record<string, unknown> = {};
        for (const [name, h] of states) detail[name] = h;
        return {
          providers: {
            status: states.some(([, s]) => s.ok) ? 'up' : 'down',
            detail,
            // Surface breaker state alongside health so an operator can tell
            // 'provider down because circuit is open' apart from 'provider
            // is actually responding 5xx'.
            breakers: this.router?.breakerStates() ?? [],
          },
        };
      },
    ]);
  }

  /**
   * Compact provider snapshot for ops dashboards / grafana scraping — strips
   * the terminus wrapper and returns plain JSON suitable for a single grid
   * row per provider:
   *   `[{ name, ok, p95Ms, errorRate, breaker, region }]`
   *
   * Stable shape so the dashboard panels can pin to fields without worrying
   * about Terminus's optional wrapper keys.
   */
  @Get('providers')
  @ApiOperation({ summary: 'Compact health summary per weather provider' })
  async providersSummary() {
    const breakerByName = Object.fromEntries(
      (this.router?.breakerStates() ?? []).map((b) => [b.name, b]),
    );
    const rows = await Promise.all(
      this.providers.map(async (p) => {
        const h = await p.health().catch(() => ({ ok: false, p95Ms: 0, errorRate: 1 }));
        const breakerInfo = breakerByName[p.name];
        return {
          name: p.name,
          ok: h.ok,
          p95Ms: h.p95Ms,
          errorRate: Number(h.errorRate.toFixed(3)),
          costTier: p.costTier,
          regions: p.regions ?? 'global',
          breaker: breakerInfo?.state ?? 'closed',
          reopensInMs: breakerInfo?.reopensInMs ?? 0,
          capabilities: p.capabilities,
        };
      }),
    );
    return {
      generatedAt: new Date().toISOString(),
      providers: rows,
    };
  }
}
