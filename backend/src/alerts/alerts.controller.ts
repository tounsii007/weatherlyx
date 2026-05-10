import { Controller, Get, Query, BadRequestException } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';

import { AlertsService } from './alerts.service.js';

@ApiTags('alerts')
@Controller('alerts')
export class AlertsController {
  constructor(private readonly svc: AlertsService) {}

  @Get()
  @ApiOperation({ summary: 'Active severe weather alerts at a point' })
  list(@Query('lat') lat: string, @Query('lon') lon: string) {
    const la = Number(lat); const lo = Number(lon);
    if (!Number.isFinite(la) || !Number.isFinite(lo)) {
      throw new BadRequestException('lat & lon required');
    }
    return this.svc.forPoint(la, lo);
  }
}
