import { Type } from 'class-transformer';
import {
  IsLatitude, IsLongitude, IsNumber, IsOptional, IsString, IsIn, IsBoolean, IsObject,
} from 'class-validator';
import { ApiPropertyOptional } from '@nestjs/swagger';
import type { Units } from '@weatherlyx/shared';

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

  @ApiPropertyOptional({ description: 'Optional structured units override' })
  @IsOptional() @IsObject()
  units?: Partial<Units>;

  @ApiPropertyOptional({ description: 'Premium ensemble blend across providers' })
  @IsOptional() @Type(() => Boolean) @IsBoolean()
  ensemble?: boolean;
}
