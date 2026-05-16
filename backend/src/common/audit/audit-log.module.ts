import { Global, Module } from '@nestjs/common';

import { DbModule } from '../../db/db.module.js';

import { AuditLogService } from './audit-log.service.js';

/**
 * Global so any feature module can inject AuditLogService without an
 * explicit imports[] entry — auditing is the kind of cross-cutting concern
 * that should be everywhere with zero ceremony.
 */
@Global()
@Module({
  imports: [DbModule],
  providers: [AuditLogService],
  exports: [AuditLogService],
})
export class AuditLogModule {}
