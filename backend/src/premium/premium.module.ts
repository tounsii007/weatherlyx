import { Module } from '@nestjs/common';

import { AuthModule } from '../auth/auth.module.js';
import { CacheModule } from '../cache/cache.module.js';
import { DbModule } from '../db/db.module.js';
import { WeatherModule } from '../weather/weather.module.js';

import { HistoricalService } from './historical.service.js';
import { PremiumController } from './premium.controller.js';
import { TripPlannerService } from './trip-planner.service.js';

@Module({
  imports: [AuthModule, WeatherModule, DbModule, CacheModule],
  controllers: [PremiumController],
  providers: [TripPlannerService, HistoricalService],
})
export class PremiumModule {}
