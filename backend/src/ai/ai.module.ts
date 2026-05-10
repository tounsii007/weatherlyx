import { Module } from '@nestjs/common';

import { LocationsModule } from '../locations/locations.module.js';
import { WeatherModule } from '../weather/weather.module.js';

import { AiSummaryService } from './ai-summary.service.js';
import { AiController } from './ai.controller.js';

@Module({
  imports: [LocationsModule, WeatherModule],
  controllers: [AiController],
  providers: [AiSummaryService],
  exports: [AiSummaryService],
})
export class AiModule {}
