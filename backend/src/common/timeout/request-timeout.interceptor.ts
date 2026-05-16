import {
  CallHandler,
  ExecutionContext,
  HttpException,
  Injectable,
  NestInterceptor,
  RequestTimeoutException,
} from '@nestjs/common';
import { Observable, throwError, TimeoutError } from 'rxjs';
import { catchError, timeout } from 'rxjs/operators';

const DEFAULT_TIMEOUT_MS = Number(process.env['REQUEST_TIMEOUT_MS'] ?? 10_000);
const SSE_PATHS = [
  '/alerts/stream', '/v1/alerts/stream',
  '/ai/summary/stream', '/v1/ai/summary/stream',
];

/**
 * Cap every HTTP request at a configurable wall-clock budget.
 *
 * Routes that legitimately hold a connection open (SSE, file streams) are
 * detected by URL prefix and bypassed — they have their own back-pressure
 * model (keepalive comments + reconnect on client) that conflicts with a
 * fixed timeout.
 *
 * On expiry we surface a 408 Request Timeout with no body content so the
 * client can decide to retry idempotently. The underlying request handler
 * is *not* forcibly cancelled — rxjs's `timeout` just stops waiting; if the
 * handler eventually completes, the result is discarded. That matches the
 * NestJS pattern recommended in the framework docs and prevents the common
 * "double-fire" bug from races between forceful cancellation and reply.
 */
@Injectable()
export class RequestTimeoutInterceptor implements NestInterceptor {
  intercept(ctx: ExecutionContext, next: CallHandler): Observable<unknown> {
    const req = ctx.switchToHttp().getRequest<{ url?: string }>();
    const url = req.url ?? '';
    if (SSE_PATHS.some((p) => url.startsWith(p))) {
      return next.handle();
    }
    return next.handle().pipe(
      timeout(DEFAULT_TIMEOUT_MS),
      catchError((err) => {
        if (err instanceof TimeoutError) {
          return throwError(() => new RequestTimeoutException('request exceeded the time budget'));
        }
        // Pass through everything else (HttpException etc.) untouched.
        return throwError(() => (err instanceof HttpException ? err : err));
      }),
    );
  }
}
