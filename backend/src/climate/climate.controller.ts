import { BadRequestException, Controller, Get, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';

import { ClimateService, type ClimateNormal } from './climate.service.js';

@ApiTags('climate')
@Controller('climate')
export class ClimateController {
  constructor(private readonly svc: ClimateService) {}

  /**
   * Decadal climate normal (mean high/low) for today's calendar day at a point.
   * Returns `{ normal: null }` when there isn't enough archive history — the UI
   * simply hides the card rather than erroring.
   */
  @Get('normal')
  @ApiOperation({ summary: "Climate normal for today's date at a coordinate" })
  async normal(
    @Query('lat') rawLat?: string,
    @Query('lon') rawLon?: string,
  ): Promise<{ normal: ClimateNormal | null }> {
    const lat = Number(rawLat);
    const lon = Number(rawLon);
    if (!Number.isFinite(lat) || !Number.isFinite(lon)) {
      throw new BadRequestException('lat & lon are required numbers');
    }
    if (lat < -90 || lat > 90 || lon < -180 || lon > 180) {
      throw new BadRequestException('lat/lon out of range');
    }
    return { normal: await this.svc.normalForToday(lat, lon) };
  }
}
