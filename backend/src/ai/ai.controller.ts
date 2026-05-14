import { Body, Controller, Post, UseGuards } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { IsIn, IsInt, IsOptional, IsString, Min } from 'class-validator';

import { AiQuotaGuard } from './ai-quota.guard.js';
import { AiSummaryService } from './ai-summary.service.js';

class AiSummaryDto {
  @IsInt() @Min(0) placeId!: number;
  @IsString() locale!: string;
  @IsOptional() @IsIn(['general', 'commute', 'family', 'outdoor'])
  audience?: 'general' | 'commute' | 'family' | 'outdoor';
}

@ApiTags('ai')
@Controller('ai')
@UseGuards(AiQuotaGuard)
export class AiController {
  constructor(private readonly svc: AiSummaryService) {}

  @Post('summary')
  @ApiOperation({ summary: 'KI-summary of a place forecast in a given locale and audience' })
  async summary(@Body() dto: AiSummaryDto) {
    return this.svc.summarize(dto.placeId, dto.locale, dto.audience ?? 'general');
  }
}
