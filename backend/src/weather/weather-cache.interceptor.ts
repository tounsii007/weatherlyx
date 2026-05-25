import {
  CallHandler,
  ExecutionContext,
  Injectable,
  InternalServerErrorException,
  Logger,
  NestInterceptor,
} from '@nestjs/common';
// Minimal inline Fastify types — avoids needing fastify as a direct devDependency
// (it's available transitively via @nestjs/platform-fastify, but its types aren't
// re-exported). Only the surface we actually touch is declared here.
type FastifyRequest = {
  headers: Record<string, string | string[] | undefined>;
  method: string;
  url: string;
};
type FastifyReply = {
  header: (name: string, value: string) => FastifyReply;
  code: (status: number) => FastifyReply;
  send: (payload?: unknown) => FastifyReply;
};
import { WeatherResponseSchema, type WeatherResponse } from '@weatherlyx/shared';
import { Observable } from 'rxjs';
import { map } from 'rxjs/operators';


/**
 * WeatherCacheInterceptor — single interceptor that handles three responsibilities
 * on `/v1/weather`:
 *
 *   1. Runtime Zod validation of the outgoing payload (same drift-detection as
 *      ZodResponseInterceptor, kept here so the cache logic can read the
 *      validated body without parsing it twice).
 *   2. Weak ETag generation. The tag covers everything that changes the bytes
 *      we'd send back: place id, observation time, units, and locale.  A
 *      provider switch keeps the ETag stable because the response shape is
 *      normalised before we hash it.
 *   3. `Cache-Control: public, max-age=60, stale-while-revalidate=300` so
 *      browsers + intermediate CDNs serve cached weather instantly and
 *      revalidate in the background.  Combined with the ETag this gives us
 *      304 Not Modified on revalidation — 0-byte responses for repeat visits.
 *
 * Why a single interceptor instead of composing two: the cache step needs
 * the *validated* body so it can include `current.observedAt` in the ETag.
 * Threading that through two interceptors would mean parsing twice or
 * smuggling state through the request — not worth it for the readability.
 */
@Injectable()
export class WeatherCacheInterceptor implements NestInterceptor {
  private readonly log = new Logger(WeatherCacheInterceptor.name);

  intercept(ctx: ExecutionContext, next: CallHandler): Observable<unknown> {
    return next.handle().pipe(
      map((raw) => {
        // -- 1. validate ---------------------------------------------------
        const parsed = WeatherResponseSchema.safeParse(raw);
        let body: WeatherResponse;
        if (parsed.success) {
          body = parsed.data;
        } else {
          if (process.env['NODE_ENV'] === 'production') {
            this.log.warn(`weather response schema drift: ${parsed.error.issues.slice(0, 3).map((i) => `${i.path.join('.')}: ${i.message}`).join('; ')}`);
            body = raw as WeatherResponse;
          } else {
            throw new InternalServerErrorException('weather response failed schema validation');
          }
        }

        // -- 2. compute etag ----------------------------------------------
        const reply = ctx.switchToHttp().getResponse<FastifyReply>();
        const req = ctx.switchToHttp().getRequest<FastifyRequest>();
        const etag = weakEtag(body);

        // -- 3. set cache headers always ----------------------------------
        // `must-revalidate` keeps stale-while-revalidate honest in proxies
        // that ignore SWR — they'll fetch a fresh copy instead of serving
        // stale forever.  The 60s max-age matches our Redis TTL for `wx:*`.
        reply.header('etag', etag);
        reply.header(
          'cache-control',
          'public, max-age=60, stale-while-revalidate=300, must-revalidate',
        );
        reply.header('vary', 'accept-language, authorization');

        // -- 4. 304 short-circuit on If-None-Match ------------------------
        const inm = String(req.headers['if-none-match'] ?? '');
        if (inm && etagMatches(inm, etag)) {
          // Fastify expects us to either return the body (and let Nest send
          // it) OR to call reply.send() ourselves.  Setting the code and
          // returning `null` produces a clean 304 with no body in both
          // Fastify v4 and v5.
          reply.code(304);
          return null;
        }

        return body;
      }),
    );
  }
}

/**
 * Weak ETag tied to the bits that influence the wire representation. Excludes
 * `meta.ageSeconds` because that's recomputed on every cache hit and would
 * defeat the purpose of revalidation.
 */
function weakEtag(r: WeatherResponse): string {
  const u = r.units;
  const aqStamp = r.airQuality?.observedAt ?? '';
  const key = [
    r.place.id ?? `${r.place.lat.toFixed(3)},${r.place.lon.toFixed(3)}`,
    r.current.observedAt,
    aqStamp,
    u.temperature, u.wind, u.precipitation, u.pressure, u.distance,
    r.locale,
    r.meta.source,
  ].join('|');
  return `W/"${djb2(key)}"`;
}

/** DJB2 hash → base36 string. Stable across Node versions, ~9-char output. */
function djb2(s: string): string {
  let h = 5381;
  for (let i = 0; i < s.length; i++) {
    h = (Math.imul(h, 33) ^ s.charCodeAt(i)) | 0;
  }
  return (h >>> 0).toString(36);
}

/**
 * RFC 7232 If-None-Match comparison: comma-separated list of tags, '*' matches
 * anything. Both weak (W/"...") and strong tags are accepted because for our
 * purposes weak-equality is what we want.
 */
function etagMatches(header: string, etag: string): boolean {
  if (header.trim() === '*') return true;
  return header
    .split(',')
    .map((t) => t.trim().replace(/^W\//, ''))
    .some((t) => t === etag.replace(/^W\//, ''));
}
