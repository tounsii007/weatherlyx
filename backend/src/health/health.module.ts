import { Module } from '@nestjs/common';
import { TerminusModule } from '@nestjs/terminus';

import { ProvidersModule } from '../providers/providers.module.js';
import { CacheModule } from '../cache/cache.module.js';
import { HealthController } from './health.controller.js';

@Module({
  imports: [TerminusModule, ProvidersModule, CacheModule],
  controllers: [HealthController],
})
export class HealthModule {}
