import { Module } from '@nestjs/common';

import { AlertsModule } from '../alerts/alerts.module.js';
import { CacheModule } from '../cache/cache.module.js';
import { LocationsModule } from '../locations/locations.module.js';
import { ProvidersModule } from '../providers/providers.module.js';

import { WeatherCacheInterceptor } from './weather-cache.interceptor.js';
import { WeatherController } from './weather.controller.js';
import { WeatherService } from './weather.service.js';

@Module({
  imports: [ProvidersModule, CacheModule, LocationsModule, AlertsModule],
  controllers: [WeatherController],
  providers: [WeatherService, WeatherCacheInterceptor],
  exports: [WeatherService],
})
export class WeatherModule {}
