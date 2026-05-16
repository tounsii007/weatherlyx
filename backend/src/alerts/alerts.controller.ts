import { Controller, Get, Query, BadRequestException, Req, Res } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';

import { AlertsService } from './alerts.service.js';

/**
 * Minimal structural typings — fastify isn't a direct backend dep, but Nest
 * injects the raw FastifyRequest/Reply at runtime. We only need the SSE
 * surface (raw.write, raw.setHeader, close event).
 */
interface SseRequest {
  on(event: 'close' | 'aborted', cb: () => void): void;
  socket?: { setKeepAlive?: (b: boolean, ms?: number) => void };
}
interface SseReply {
  raw: {
    setHeader: (k: string, v: string) => void;
    write: (chunk: string) => boolean;
    end: () => void;
    flushHeaders?: () => void;
  };
}

@ApiTags('alerts')
@Controller('alerts')
export class AlertsController {
  constructor(private readonly svc: AlertsService) {}

  @Get()
  @ApiOperation({ summary: 'Active severe weather alerts at a point' })
  list(@Query('lat') lat: string, @Query('lon') lon: string) {
    const la = Number(lat); const lo = Number(lon);
    if (!Number.isFinite(la) || !Number.isFinite(lo)) {
      throw new BadRequestException('lat & lon required');
    }
    return this.svc.forPoint(la, lo);
  }

  /**
   * Server-Sent Events stream of new alerts.
   *
   * The browser keeps one TCP connection open and receives `event: alert`
   * messages whenever `alerts-ingest` publishes a new id to Redis. A
   * `: keepalive` comment every 25 s prevents proxies (Cloudflare, nginx,
   * AWS ALB) from dropping the stream after their idle-timeout window.
   *
   * The client supplies optional lat/lon as a query param if it wants to
   * filter the stream — we leave that to the client because the server
   * filter would need a per-connection geo cursor that's overkill at this
   * traffic shape.
   */
  @Get('stream')
  @ApiOperation({ summary: 'Server-Sent Events stream of new severe weather alerts' })
  stream(@Req() req: SseRequest, @Res() res: SseReply): void {
    res.raw.setHeader('content-type', 'text/event-stream');
    res.raw.setHeader('cache-control', 'no-cache, no-transform');
    res.raw.setHeader('connection', 'keep-alive');
    res.raw.setHeader('x-accel-buffering', 'no'); // tells nginx to flush each chunk
    res.raw.flushHeaders?.();
    req.socket?.setKeepAlive?.(true, 60_000);

    res.raw.write(': hello\n\n');

    const heartbeat = setInterval(() => {
      try { res.raw.write(': keepalive\n\n'); } catch {/* close handler fires next */}
    }, 25_000);

    const unsubscribe = this.svc.subscribeNew((alert) => {
      if (!alert) return;
      try {
        res.raw.write('event: alert\n');
        res.raw.write(`data: ${JSON.stringify(alert)}\n\n`);
      } catch {/* connection went away mid-write */}
    });

    const cleanup = () => {
      clearInterval(heartbeat);
      unsubscribe();
      try { res.raw.end(); } catch {/* already closed */}
    };
    req.on('close', cleanup);
    req.on('aborted', cleanup);
  }
}
