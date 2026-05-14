import { Module } from '@nestjs/common';

import { CacheModule } from '../cache/cache.module.js';
import { LocationsModule } from '../locations/locations.module.js';
import { ProvidersModule } from '../providers/providers.module.js';

import { WeatherController } from './weather.controller.js';
import { WeatherService } from './weather.service.js';

@Module({
  imports: [ProvidersModule, CacheModule, LocationsModule],
  controllers: [WeatherController],
  providers: [WeatherService],
  exports: [WeatherService],
})
export class WeatherModule {}
