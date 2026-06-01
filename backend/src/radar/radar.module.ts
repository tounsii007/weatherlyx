import { Module } from '@nestjs/common';

import { CacheModule } from '../cache/cache.module.js';

import { RadarController } from './radar.controller.js';
import { RadarService } from './radar.service.js';

@Module({
  imports: [CacheModule],
  controllers: [RadarController],
  providers: [RadarService],
  exports: [RadarService],
})
export class RadarModule {}
