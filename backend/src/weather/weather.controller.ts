import { Controller, Get, Query, BadRequestException } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';

import { WeatherService } from './weather.service.js';
import { WeatherQueryDto } from './dto/weather-query.dto.js';

@ApiTags('weather')
@Controller('weather')
export class WeatherController {
  constructor(private readonly svc: WeatherService) {}

  @Get()
  @ApiOperation({ summary: 'Current + hourly + daily weather for a place or coordinate' })
  async getWeather(@Query() q: WeatherQueryDto) {
    if (q.placeId == null && (q.lat == null || q.lon == null)) {
      throw new BadRequestException('Provide either placeId or both lat & lon');
    }
    return this.svc.getWeather(q);
  }
}
