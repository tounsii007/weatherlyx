import { Module } from '@nestjs/common';

import { PushSenderService } from './push-sender.service.js';

/**
 * Shared push transport. Exposes one `PushSenderService` reused by every
 * notification sender worker (alert fanout, daily summary, rain-start).
 */
@Module({
  providers: [PushSenderService],
  exports: [PushSenderService],
})
export class PushModule {}
