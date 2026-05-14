import { Controller, Get, Inject } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import type { HealthCheckService} from '@nestjs/terminus';
import { HealthCheck } from '@nestjs/terminus';

import { RedisService } from '../cache/redis.service.js';
import type { WeatherProvider } from '../providers/provider.interface.js';

@ApiTags('health')
@Controller('health')
export class HealthController {
  constructor(
    private readonly hc: HealthCheckService,
    private readonly redis: RedisService,
    @Inject('WEATHER_PROVIDERS') private readonly providers: WeatherProvider[],
  ) {}

  @Get()
  @HealthCheck()
  async check() {
    return this.hc.check([
      async () => {
        const pong = await this.redis.raw().ping();
        return { redis: { status: pong === 'PONG' ? 'up' : 'down' } };
      },
      async () => {
        const states = await Promise.all(
          this.providers.map(async (p) => [p.name, await p.health().catch(() => ({ ok: false }))] as const),
        );
        const detail: Record<string, unknown> = {};
        for (const [name, h] of states) detail[name] = h;
        return { providers: { status: states.some(([, s]) => s.ok) ? 'up' : 'down', detail } };
      },
    ]);
  }
}
