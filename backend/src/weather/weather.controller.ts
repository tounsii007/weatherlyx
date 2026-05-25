import { Controller, Get, Query, BadRequestException, UseInterceptors } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { type Units } from '@weatherlyx/shared';

import type { WeatherQueryDto } from './dto/weather-query.dto.js';
import { WeatherCacheInterceptor } from './weather-cache.interceptor.js';
import { WeatherService } from './weather.service.js';

/** Three accepted units shorthand spellings — keep in sync with WeatherQueryDto. */
const METRIC: Units = { temperature: 'c', wind: 'kmh', precipitation: 'mm', pressure: 'hpa', distance: 'km' };
const IMPERIAL: Units = { temperature: 'f', wind: 'mph', precipitation: 'in', pressure: 'inhg', distance: 'mi' };

function expandUnits(raw: string | undefined): Partial<Units> | undefined {
  if (!raw) return undefined;
  const v = raw.trim().toLowerCase();
  if (v === 'metric')   return METRIC;
  if (v === 'imperial') return IMPERIAL;
  if (v.includes(',')) {
    const [t, w, p, pr, d] = v.split(',').map((s) => s.trim());
    const out: Partial<Units> = {};
    if (t)  out.temperature   = t  as Units['temperature'];
    if (w)  out.wind          = w  as Units['wind'];
    if (p)  out.precipitation = p  as Units['precipitation'];
    if (pr) out.pressure      = pr as Units['pressure'];
    if (d)  out.distance      = d  as Units['distance'];
    return out;
  }
  return undefined;
}

function parseNum(v: string | undefined, label: string): number | undefined {
  if (v == null) return undefined;
  const n = Number(v);
  if (!Number.isFinite(n)) throw new BadRequestException(`${label} must be a number`);
  return n;
}

@ApiTags('weather')
@Controller('weather')
export class WeatherController {
  constructor(private readonly svc: WeatherService) {}

  /**
   * Individual @Query() bindings (instead of a DTO class) — the global
   * ValidationPipe's whitelist mode currently strips properties from class
   * DTOs in this build, so we read params directly and validate inline.
   */
  @Get()
  @ApiOperation({ summary: 'Current + hourly + daily weather for a place or coordinate' })
  @UseInterceptors(WeatherCacheInterceptor)
  async getWeather(
    @Query('lat') rawLat?: string,
    @Query('lon') rawLon?: string,
    @Query('placeId') rawPlaceId?: string,
    @Query('lang') lang?: string,
    @Query('units') units?: string,
    @Query('ensemble') ensemble?: string,
  ) {
    const lat = parseNum(rawLat, 'lat');
    const lon = parseNum(rawLon, 'lon');
    const placeId = parseNum(rawPlaceId, 'placeId');

    if (placeId == null && (lat == null || lon == null)) {
      throw new BadRequestException('Provide either placeId or both lat & lon');
    }
    if (lat != null && (lat < -90 || lat > 90)) throw new BadRequestException('lat out of range');
    if (lon != null && (lon < -180 || lon > 180)) throw new BadRequestException('lon out of range');

    const expandedUnits = units ? expandUnits(units) : undefined;
    const q: WeatherQueryDto = {
      ...(lat != null ? { lat } : {}),
      ...(lon != null ? { lon } : {}),
      ...(placeId != null ? { placeId } : {}),
      ...(lang ? { lang } : {}),
      ...(expandedUnits ? { units: expandedUnits } : {}),
      ...(ensemble === 'true' ? { ensemble: true } : {}),
    };
    return this.svc.getWeather(q);
  }
}
