import { Module } from '@nestjs/common';

import { AuthModule } from '../auth/auth.module.js';
import { DbModule } from '../db/db.module.js';

import { BillingController } from './billing.controller.js';
import { BillingService } from './billing.service.js';
import { CheckoutService } from './checkout.service.js';
import { RevenueCatService } from './revenuecat.service.js';

@Module({
  // AuthModule provides JwtAuthGuard for the authenticated checkout route.
  imports: [DbModule, AuthModule],
  controllers: [BillingController],
  providers: [BillingService, RevenueCatService, CheckoutService],
  exports: [BillingService, RevenueCatService, CheckoutService],
})
export class BillingModule {}
