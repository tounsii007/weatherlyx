import { Module } from '@nestjs/common';

import { LocationsModule } from '../locations/locations.module.js';
import { WeatherModule } from '../weather/weather.module.js';
import { CacheModule } from '../cache/cache.module.js';
import { AuthModule } from '../auth/auth.module.js';

import { AiSummaryService } from './ai-summary.service.js';
import { AiController } from './ai.controller.js';
import { AiQuotaGuard } from './ai-quota.guard.js';

@Module({
  imports: [LocationsModule, WeatherModule, CacheModule, AuthModule],
  controllers: [AiController],
  providers: [AiSummaryService, AiQuotaGuard],
  exports: [AiSummaryService],
})
export class AiModule {}
