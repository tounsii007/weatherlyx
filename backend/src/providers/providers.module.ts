import { Module } from '@nestjs/common';

import { OpenMeteoProvider } from './open-meteo.provider.js';
import { OpenWeatherMapProvider } from './openweathermap.provider.js';
import { WeatherApiProvider } from './weatherapi.provider.js';
import { TomorrowIoProvider } from './tomorrow-io.provider.js';
import { MeteomaticsProvider } from './meteomatics.provider.js';
import { ProviderRouterService } from './provider-router.service.js';
import { WeatherProvider } from './provider.interface.js';

const providers = [
  OpenMeteoProvider,
  OpenWeatherMapProvider,
  WeatherApiProvider,
  TomorrowIoProvider,
  MeteomaticsProvider,
];

@Module({
  providers: [
    ...providers,
    {
      provide: 'WEATHER_PROVIDERS',
      useFactory: (...impls: WeatherProvider[]) => impls.filter((p) => p.name),
      inject: providers,
    },
    ProviderRouterService,
  ],
  exports: [ProviderRouterService, 'WEATHER_PROVIDERS'],
})
export class ProvidersModule {}
