import { Module } from '@nestjs/common';

import { CacheModule } from '../cache/cache.module.js';

import { ClimateController } from './climate.controller.js';
import { ClimateService } from './climate.service.js';

@Module({
  imports: [CacheModule],
  controllers: [ClimateController],
  providers: [ClimateService],
  exports: [ClimateService],
})
export class ClimateModule {}
