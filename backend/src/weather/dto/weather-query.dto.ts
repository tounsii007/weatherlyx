import { ApiPropertyOptional } from '@nestjs/swagger';
import type { Units } from '@weatherlyx/shared';
import { Transform, Type } from 'class-transformer';
import {
  IsLatitude, IsLongitude, IsNumber, IsOptional, IsString, IsIn, IsBoolean, IsObject,
} from 'class-validator';

/**
 * Accept three shorthand spellings for the `units` query parameter:
 *
 *   units=metric                 → {temperature:c, wind:kmh, precipitation:mm, pressure:hpa, distance:km}
 *   units=imperial               → {temperature:f, wind:mph, precipitation:in, pressure:inhg, distance:mi}
 *   units=c,kmh,in,hpa,mi        → positional 5-token CSV (temp,wind,precip,pressure,distance)
 *
 * Anything else (a structured object or a single key) is passed through
 * untouched, so callers can still send `units.temperature=f` independently.
 */
const METRIC: Units = { temperature: 'c', wind: 'kmh', precipitation: 'mm', pressure: 'hpa', distance: 'km' };
const IMPERIAL: Units = { temperature: 'f', wind: 'mph', precipitation: 'in', pressure: 'inhg', distance: 'mi' };

function expandUnits(raw: unknown): Partial<Units> | undefined {
  if (raw == null) return undefined;
  if (typeof raw === 'object') return raw as Partial<Units>;
  if (typeof raw !== 'string') return undefined;
  const v = raw.trim().toLowerCase();
  if (v === '' ) return undefined;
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

export class WeatherQueryDto {
  @ApiPropertyOptional({ example: 36.806, description: 'Latitude (required if no placeId)' })
  @IsOptional() @Type(() => Number) @IsLatitude()
  lat?: number;

  @ApiPropertyOptional({ example: 10.181, description: 'Longitude (required if no placeId)' })
  @IsOptional() @Type(() => Number) @IsLongitude()
  lon?: number;

  @ApiPropertyOptional({ example: 2464470, description: 'Internal place id (preferred)' })
  @IsOptional() @Type(() => Number) @IsNumber()
  placeId?: number;

  @ApiPropertyOptional({ example: 'de' })
  @IsOptional() @IsString()
  lang?: string;

  @ApiPropertyOptional({ enum: ['c', 'f'] })
  @IsOptional() @IsIn(['c', 'f'])
  'units.temperature'?: 'c' | 'f';

  @ApiPropertyOptional({ enum: ['kmh', 'ms', 'mph', 'kn', 'bft'] })
  @IsOptional() @IsIn(['kmh', 'ms', 'mph', 'kn', 'bft'])
  'units.wind'?: 'kmh' | 'ms' | 'mph' | 'kn' | 'bft';

  @ApiPropertyOptional({ enum: ['mm', 'in'] })
  @IsOptional() @IsIn(['mm', 'in'])
  'units.precipitation'?: 'mm' | 'in';

  @ApiPropertyOptional({ enum: ['hpa', 'inhg', 'mmhg'] })
  @IsOptional() @IsIn(['hpa', 'inhg', 'mmhg'])
  'units.pressure'?: 'hpa' | 'inhg' | 'mmhg';

  @ApiPropertyOptional({ enum: ['km', 'mi'] })
  @IsOptional() @IsIn(['km', 'mi'])
  'units.distance'?: 'km' | 'mi';

  @ApiPropertyOptional({
    description: "Units shorthand. Accepts 'metric', 'imperial', a positional CSV (temp,wind,precip,pressure,distance), or an object.",
  })
  @IsOptional()
  @Transform(({ value }) => expandUnits(value))
  @IsObject()
  units?: Partial<Units>;

  @ApiPropertyOptional({ description: 'Premium ensemble blend across providers' })
  @IsOptional() @Type(() => Boolean) @IsBoolean()
  ensemble?: boolean;
}
