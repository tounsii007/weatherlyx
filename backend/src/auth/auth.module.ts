import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';

import { DbModule } from '../db/db.module.js';

import { AuthGuardService } from './auth-guard.service.js';
import { AuthController } from './auth.controller.js';
import { AuthService } from './auth.service.js';
import { JwtAuthGuard } from './jwt-auth.guard.js';

@Module({
  imports: [
    DbModule,
    JwtModule.register({
      secret: process.env['JWT_ACCESS_SECRET'] ?? 'dev-only-change-me',
      // expiresIn is typed as `string | number` (StringValue from `ms`) in
      // newer @nestjs/jwt — env-var strings are valid at runtime but the
      // literal-template type is stricter than `string`.
      signOptions: { expiresIn: (process.env['JWT_ACCESS_TTL'] ?? '15m') as `${number}${'m' | 's' | 'h' | 'd'}` },
    }),
  ],
  controllers: [AuthController],
  providers: [AuthService, AuthGuardService, JwtAuthGuard],
  exports: [AuthService, AuthGuardService, JwtAuthGuard, JwtModule],
})
export class AuthModule {}
