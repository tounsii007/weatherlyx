import { Body, Controller, Get, Query, Post, UseGuards, BadRequestException } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMinSize, IsArray, IsISO8601, IsInt, IsNumber, IsOptional, IsString, Max, Min,
  ValidateNested,
} from 'class-validator';

import { Premium } from '../auth/auth.decorators.js';
import { JwtAuthGuard } from '../auth/jwt-auth.guard.js';

import { HistoricalService } from './historical.service.js';
import { TripPlannerService} from './trip-planner.service.js';
import { type TripLeg } from './trip-planner.service.js';

class PointDto {
  @IsNumber() @Min(-90) @Max(90) lat!: number;
  @IsNumber() @Min(-180) @Max(180) lon!: number;
  @IsOptional() @IsInt() placeId?: number;
}

class TripLegDto implements TripLeg {
  @IsString() name!: string;
  @IsISO8601() departAt!: string;
  @ValidateNested() @Type(() => PointDto) from!: PointDto;
  @ValidateNested() @Type(() => PointDto) to!: PointDto;
  @IsInt() @Min(1) @Max(48 * 60) durationMinutes!: number;
}

class TripDto {
  @IsArray() @ArrayMinSize(1) @ValidateNested({ each: true }) @Type(() => TripLegDto)
  legs!: TripLegDto[];
}

@ApiTags('premium')
@ApiBearerAuth()
@Controller('premium')
@UseGuards(JwtAuthGuard)
@Premium()
export class PremiumController {
  constructor(
    private readonly tripPlanner: TripPlannerService,
    private readonly historical: HistoricalService,
  ) {}

  @Post('trip')
  @ApiOperation({ summary: 'Score weather risk for a multi-leg trip' })
  async trip(@Body() dto: TripDto) {
    return { legs: await this.tripPlanner.score(dto.legs) };
  }

  @Get('historical')
  @ApiOperation({ summary: 'Daily historical weather + climatology delta' })
  async history(
    @Query('lat') lat: string,
    @Query('lon') lon: string,
    @Query('from') from: string,
    @Query('to') to: string,
    @Query('placeId') placeId?: string,
  ) {
    const la = Number(lat), lo = Number(lon);
    if (!Number.isFinite(la) || !Number.isFinite(lo)) throw new BadRequestException('lat/lon required');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(from) || !/^\d{4}-\d{2}-\d{2}$/.test(to)) {
      throw new BadRequestException('from/to must be YYYY-MM-DD');
    }
    if (Date.parse(to) - Date.parse(from) > 366 * 86_400_000) {
      throw new BadRequestException('range too long (max 366 days per call)');
    }
    return this.historical.range(la, lo, from, to, placeId ? Number(placeId) : undefined);
  }
}
