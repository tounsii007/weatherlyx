import { Logger, Module } from '@nestjs/common';

import { MeteomaticsProvider } from './meteomatics.provider.js';
import { OpenMeteoProvider } from './open-meteo.provider.js';
import { OpenWeatherMapProvider } from './openweathermap.provider.js';
import { ProviderRouterService } from './provider-router.service.js';
import type { WeatherProvider } from './provider.interface.js';
import { TomorrowIoProvider } from './tomorrow-io.provider.js';
import { WeatherApiProvider } from './weatherapi.provider.js';

const ALL_PROVIDERS = [
  OpenMeteoProvider,
  OpenWeatherMapProvider,
  WeatherApiProvider,
  TomorrowIoProvider,
  MeteomaticsProvider,
];

/**
 * Operators can disable specific providers via env without rebuilding the
 * image. Use either:
 *
 *   DISABLED_PROVIDERS=openweathermap,tomorrow-io
 *
 * (comma-separated provider `name` field values) or simply omit the API key
 * — providers without their required key in env are auto-skipped to keep
 * the breaker stats clean of permanent 401/403 noise.
 */
const log = new Logger('ProvidersModule');

function parseDisabledList(): Set<string> {
  const raw = process.env['DISABLED_PROVIDERS'] ?? '';
  return new Set(
    raw
      .split(',')
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean),
  );
}

/**
 * Does this provider have the credentials it needs to make a real call?
 * Open-Meteo is keyless; the rest need a key/credentials pair from env.
 */
function hasCredentials(name: string): boolean {
  switch (name) {
    case 'open-meteo':       return true;
    case 'openweathermap':   return !!process.env['OPENWEATHERMAP_KEY'];
    case 'weatherapi':       return !!process.env['WEATHERAPI_KEY'];
    case 'tomorrow-io':      return !!process.env['TOMORROW_IO_KEY'];
    case 'meteomatics':      return !!(process.env['METEOMATICS_USER'] && process.env['METEOMATICS_PASS']);
    default: return true;
  }
}

const disabled = parseDisabledList();
// Read the provider's static `name` from a temporary instance so the env
// switch stays declarative and the constructors don't need to know about
// each other.
const enabledProviders = ALL_PROVIDERS.filter((Cls) => {
  // Each provider declares `readonly name = '...'` as an instance property,
  // so we peek by constructing a throw-away instance.  Instances are cheap
  // here — they only set up a few local timestamp arrays.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const probe = new (Cls as any)();
  const n: string = probe.name;
  if (disabled.has(n)) {
    log.log(`provider "${n}" disabled via DISABLED_PROVIDERS env`);
    return false;
  }
  if (!hasCredentials(n)) {
    log.log(`provider "${n}" disabled — no credentials in env`);
    return false;
  }
  return true;
});

if (enabledProviders.length === 0) {
  // Better to surface an obvious config error early than to boot a backend
  // that returns 500 on every weather request.
  log.error('No enabled providers — re-enable at least one in DISABLED_PROVIDERS or set its API key');
}

@Module({
  providers: [
    ...enabledProviders,
    {
      provide: 'WEATHER_PROVIDERS',
      useFactory: (...impls: WeatherProvider[]) => impls.filter((p) => p.name),
      inject: enabledProviders,
    },
    ProviderRouterService,
  ],
  exports: [ProviderRouterService, 'WEATHER_PROVIDERS'],
})
export class ProvidersModule {}
