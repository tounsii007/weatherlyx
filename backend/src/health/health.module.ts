import { Module } from '@nestjs/common';
import { TerminusModule } from '@nestjs/terminus';

import { CacheModule } from '../cache/cache.module.js';
import { DbModule } from '../db/db.module.js';
import { ProvidersModule } from '../providers/providers.module.js';

import { HealthController } from './health.controller.js';

@Module({
  imports: [TerminusModule, ProvidersModule, CacheModule, DbModule],
  controllers: [HealthController],
})
export class HealthModule {}
