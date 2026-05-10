import { Global, Module } from '@nestjs/common';

import { MetricsController } from './metrics.controller.js';

@Global()
@Module({
  controllers: [MetricsController],
})
export class MetricsModule {}
