import type {
  CallHandler, ExecutionContext, NestInterceptor} from '@nestjs/common';
import { Injectable
} from '@nestjs/common';
import type { Observable } from 'rxjs';
import { tap } from 'rxjs/operators';

import { httpDuration } from './metrics.controller.js';

/**
 * Records `http_request_duration_seconds` for every Nest HTTP call.
 *
 * We use the route template (`/v1/weather`, not the concrete URL) so cardinality
 * stays bounded. Status code comes from the response; in the rare case the
 * handler throws before status is set, we use 500.
 */
@Injectable()
export class MetricsInterceptor implements NestInterceptor {
  intercept(ctx: ExecutionContext, next: CallHandler): Observable<unknown> {
    if (ctx.getType() !== 'http') return next.handle();
    const http = ctx.switchToHttp();
    const req = http.getRequest<{ method: string; routerPath?: string; raw?: { url: string }; route?: { path: string } }>();
    const res = http.getResponse<{ statusCode: number }>();
    const start = process.hrtime.bigint();

    return next.handle().pipe(
      tap({
        next: () => record(ctx, req, res, start),
        error: () => record(ctx, req, res, start, 500),
      }),
    );
  }
}

function record(
  ctx: ExecutionContext,
  req: { method: string; routerPath?: string; route?: { path: string }; raw?: { url: string } },
  res: { statusCode: number },
  start: bigint,
  forceStatus?: number,
) {
  const seconds = Number(process.hrtime.bigint() - start) / 1e9;
  const route = req.routerPath ?? req.route?.path ?? 'unknown';
  if (route === '/metrics' || route === '/v1/metrics') return; // self-scraping
  httpDuration.observe(
    { method: req.method, route, status_code: String(forceStatus ?? res.statusCode ?? 200) },
    seconds,
  );
  void ctx;
}
