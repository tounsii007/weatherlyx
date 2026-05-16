import {
  CallHandler,
  ExecutionContext,
  Injectable,
  InternalServerErrorException,
  Logger,
  NestInterceptor,
} from '@nestjs/common';
import { Observable, throwError } from 'rxjs';
import { catchError, map } from 'rxjs/operators';
import { ZodError, type ZodTypeAny, type z as zNamespace } from 'zod';

/**
 * Runtime-validate controller responses against a Zod schema before they
 * leave the process.
 *
 * Why?
 *   class-validator already covers *inbound* request bodies. But our
 *   *outbound* responses are typed-only. A provider that silently changes
 *   its schema (Tomorrow.io dropping `feelsLike` for a region, say) will
 *   sail past `tsc` and ship broken JSON to clients. Adding a Zod parse
 *   at the wire surfaces those drifts as a 500 in dev/staging before they
 *   hit users.
 *
 * Production behaviour:
 *   - dev / test: validation failures throw and the dev sees a stack.
 *   - production: a counter is incremented, the malformed response is
 *     still returned (we don't want to take ourselves offline), and the
 *     Zod error is logged for an alert to fire on.
 */

const log = new Logger('ZodResponseInterceptor');

@Injectable()
export class ZodResponseInterceptor<T extends ZodTypeAny> implements NestInterceptor {
  constructor(private readonly schema: T) {}

  intercept(_ctx: ExecutionContext, next: CallHandler): Observable<zNamespace.infer<T>> {
    return next.handle().pipe(
      map((value: unknown) => {
        const result = this.schema.safeParse(value);
        if (result.success) return result.data;
        const summary = formatZodIssues(result.error);
        if (process.env['NODE_ENV'] === 'production') {
          log.warn(`response failed schema validation: ${summary}`);
          // Don't 500 in prod — the typed value still goes out. Operators
          // alert on the log line / metric counter.
          return value as zNamespace.infer<T>;
        }
        throw new InternalServerErrorException(`response failed schema: ${summary}`);
      }),
      catchError((err) => throwError(() => err)),
    );
  }
}

function formatZodIssues(err: ZodError): string {
  return err.issues
    .slice(0, 3)
    .map((i: { path: Array<string | number>; message: string }) => `${i.path.join('.')}: ${i.message}`)
    .join('; ');
}

/**
 * Sugar: `@UseInterceptors(zodResponse(WeatherResponseSchema))` reads more
 * naturally at the route than constructing the class manually.
 */
export function zodResponse<T extends ZodTypeAny>(schema: T): NestInterceptor {
  return new ZodResponseInterceptor(schema);
}
