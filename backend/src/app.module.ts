import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { APP_GUARD, APP_INTERCEPTOR } from '@nestjs/core';
import { TerminusModule } from '@nestjs/terminus';
import { ThrottlerModule, ThrottlerGuard } from '@nestjs/throttler';

import { AiModule } from './ai/ai.module.js';
import { AlertsModule } from './alerts/alerts.module.js';
import { AuthModule } from './auth/auth.module.js';
import { BillingModule } from './billing/billing.module.js';
import { CacheModule } from './cache/cache.module.js';
import { ClimateModule } from './climate/climate.module.js';
import { AuditLogModule } from './common/audit/audit-log.module.js';
import { MetricsInterceptor } from './common/metrics/metrics.interceptor.js';
import { MetricsModule } from './common/metrics/metrics.module.js';
import { RequestTimeoutInterceptor } from './common/timeout/request-timeout.interceptor.js';
import { DbModule } from './db/db.module.js';
import { HealthModule } from './health/health.module.js';
import { LocationsModule } from './locations/locations.module.js';
import { MeModule } from './me/me.module.js';
import { PremiumModule } from './premium/premium.module.js';
import { ProvidersModule } from './providers/providers.module.js';
import { PushModule } from './push/push.module.js';
import { RadarModule } from './radar/radar.module.js';
import { WeatherModule } from './weather/weather.module.js';

@Module({
  imports: [
    // .env lives at the monorepo root, not inside backend/.  We try both so
    // a per-package backend/.env (CI / docker) still wins, but the typical
    // dev workflow (single `.env` at the root) is supported out of the box.
    ConfigModule.forRoot({
      isGlobal: true,
      cache: true,
      expandVariables: true,
      envFilePath: ['.env', '../.env'],
    }),
    ThrottlerModule.forRoot([
      { name: 'short',  ttl: 1_000,  limit: 5 },
      { name: 'medium', ttl: 10_000, limit: 30 },
      { name: 'long',   ttl: 60_000, limit: Number(process.env['RATELIMIT_ANON_PER_MIN'] ?? 60) },
    ]),
    TerminusModule,
    DbModule,
    CacheModule,
    AuditLogModule,
    MetricsModule,
    ProvidersModule,
    LocationsModule,
    WeatherModule,
    AlertsModule,
    ClimateModule,
    AiModule,
    AuthModule,
    BillingModule,
    MeModule,
    PremiumModule,
    PushModule,
    RadarModule,
    HealthModule,
  ],
  providers: [
    { provide: APP_GUARD, useClass: ThrottlerGuard },
    // Order matters — RequestTimeout wraps the MetricsInterceptor so the
    // metric carries the correct outcome on timeout.
    { provide: APP_INTERCEPTOR, useClass: RequestTimeoutInterceptor },
    { provide: APP_INTERCEPTOR, useClass: MetricsInterceptor },
  ],
})
export class AppModule {}
