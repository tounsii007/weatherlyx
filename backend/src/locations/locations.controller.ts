import { Controller, Get, Query, BadRequestException } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';

import { LocationsService } from './locations.service.js';

@ApiTags('places')
@Controller('places')
export class LocationsController {
  constructor(private readonly svc: LocationsService) {}

  @Get('search')
  @ApiOperation({ summary: 'Autocomplete places worldwide (city / town / village / postcode)' })
  async search(
    @Query('q') q: string,
    @Query('lang') lang = 'en',
    @Query('limit') limit = '10',
    @Query('lat') lat?: string,
    @Query('lon') lon?: string,
  ) {
    if (!q || q.trim().length < 1) throw new BadRequestException('q is required');
    const near =
      lat != null && lon != null ? { lat: Number(lat), lon: Number(lon) } : undefined;
    return this.svc.search(q, lang, Math.min(20, Number(limit) || 10), near);
  }

  @Get('nearby')
  @ApiOperation({ summary: 'Reverse geocode — nearest place within 50 km' })
  async nearby(@Query('lat') lat: string, @Query('lon') lon: string) {
    const la = Number(lat); const lo = Number(lon);
    if (!Number.isFinite(la) || !Number.isFinite(lo)) {
      throw new BadRequestException('lat & lon required');
    }
    return this.svc.nearest(la, lo);
  }

  @Get('top')
  @ApiOperation({ summary: 'Top N most-populated places worldwide — used by web SSG' })
  async top(@Query('limit') limit = '200') {
    return this.svc.top(Math.min(20_000, Number(limit) || 200));
  }
}
