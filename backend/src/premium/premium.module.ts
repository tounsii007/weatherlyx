import { Module } from '@nestjs/common';

import { AuthModule } from '../auth/auth.module.js';
import { PremiumGuard } from '../auth/premium.guard.js';
import { CacheModule } from '../cache/cache.module.js';
import { DbModule } from '../db/db.module.js';
import { WeatherModule } from '../weather/weather.module.js';

import { HistoricalService } from './historical.service.js';
import { PremiumController } from './premium.controller.js';
import { TripPlannerService } from './trip-planner.service.js';

@Module({
  imports: [AuthModule, WeatherModule, DbModule, CacheModule],
  controllers: [PremiumController],
  // PremiumGuard is referenced by @UseGuards on the controller; provide it
  // locally so Nest's DI can construct it. It has no dependencies and reads the
  // PREMIUM_ENFORCED flag at request time.
  providers: [TripPlannerService, HistoricalService, PremiumGuard],
})
export class PremiumModule {}
