import { Body, Controller, Get, Post, Query, Req, Res, UseGuards } from '@nestjs/common';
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

interface SseRequest { on(event: 'close' | 'aborted', cb: () => void): void }
interface SseReply {
  raw: {
    setHeader: (k: string, v: string) => void;
    write: (chunk: string) => boolean;
    end: () => void;
    flushHeaders?: () => void;
  };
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

  /**
   * Streaming variant. Emits one `event: token` per text chunk, then a
   * final `event: done`. UI shows a typewriter effect; perceived latency
   * drops from 2-3 s (waiting for the full response) to < 200 ms (first
   * token).
   *
   * Sent over GET so EventSource can connect natively. Quota guard applies
   * the same way it does to the POST variant.
   */
  @Get('summary/stream')
  @ApiOperation({ summary: 'SSE stream of an AI summary as it is generated' })
  async stream(
    @Query('placeId') placeId: string,
    @Query('locale') locale: string,
    @Query('audience') audience: string | undefined,
    @Req() req: SseRequest,
    @Res() res: SseReply,
  ): Promise<void> {
    res.raw.setHeader('content-type', 'text/event-stream');
    res.raw.setHeader('cache-control', 'no-cache, no-transform');
    res.raw.setHeader('connection', 'keep-alive');
    res.raw.setHeader('x-accel-buffering', 'no');
    res.raw.flushHeaders?.();

    let cancelled = false;
    const cancel = () => { cancelled = true; };
    req.on('close', cancel);
    req.on('aborted', cancel);

    try {
      const gen = this.svc.streamSummary(
        Number(placeId),
        locale ?? 'en',
        audience ?? 'general',
      );
      for await (const chunk of gen) {
        if (cancelled) break;
        res.raw.write(`event: token\ndata: ${JSON.stringify(chunk)}\n\n`);
      }
      if (!cancelled) res.raw.write('event: done\ndata: {}\n\n');
    } finally {
      try { res.raw.end(); } catch {/* already closed */}
    }
  }
}
