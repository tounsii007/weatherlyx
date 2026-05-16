import { Controller, Get, Query, BadRequestException, UseInterceptors } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { WeatherResponseSchema } from '@weatherlyx/shared';

import { zodResponse } from '../common/validation/zod-response.interceptor.js';

import type { WeatherQueryDto } from './dto/weather-query.dto.js';
import { WeatherService } from './weather.service.js';

@ApiTags('weather')
@Controller('weather')
export class WeatherController {
  constructor(private readonly svc: WeatherService) {}

  @Get()
  @ApiOperation({ summary: 'Current + hourly + daily weather for a place or coordinate' })
  @UseInterceptors(zodResponse(WeatherResponseSchema))
  async getWeather(@Query() q: WeatherQueryDto) {
    if (q.placeId == null && (q.lat == null || q.lon == null)) {
      throw new BadRequestException('Provide either placeId or both lat & lon');
    }
    return this.svc.getWeather(q);
  }
}
