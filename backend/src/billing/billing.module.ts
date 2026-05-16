import { Module } from '@nestjs/common';

import { DbModule } from '../db/db.module.js';

import { BillingController } from './billing.controller.js';
import { BillingService } from './billing.service.js';
import { RevenueCatService } from './revenuecat.service.js';

@Module({
  imports: [DbModule],
  controllers: [BillingController],
  providers: [BillingService, RevenueCatService],
  exports: [BillingService, RevenueCatService],
})
export class BillingModule {}
