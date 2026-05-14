import type { CanActivate, ExecutionContext} from '@nestjs/common';
import { Injectable, HttpException, HttpStatus } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';

import { RedisService } from '../cache/redis.service.js';

/**
 * AI summary quota guard.
 *
 * Soft caps to keep our Anthropic spend bounded:
 *   - Anonymous: 5/min, 100/day per IP
 *   - Free user: 10/min, 1000/day per user
 *   - Premium:   60/min, 50_000/day per user (effectively unbounded)
 *
 * Authentication is optional — we still serve anonymous traffic, just at the
 * tighter cap. If an Authorization header is present and valid we promote the
 * caller to their actual tier. Invalid tokens are treated as anonymous rather
 * than 401 so a stale token doesn't break the public AI surface.
 *
 * On hit-limit we throw HTTP 429 for per-minute spikes and HTTP 402 (Payment
 * Required) for the daily cap so the client can render a paywall.
 */
@Injectable()
export class AiQuotaGuard implements CanActivate {
  constructor(
    private readonly redis: RedisService,
    private readonly jwt?: JwtService,
  ) {}

  async canActivate(ctx: ExecutionContext): Promise<boolean> {
    const req = ctx.switchToHttp().getRequest();
    let user = req.user as { sub: string; tier?: string } | undefined;
    // Optional auth: parse a bearer token if present, but never reject.
    if (!user && this.jwt) {
      const auth = req.headers?.['authorization'];
      if (typeof auth === 'string' && auth.startsWith('Bearer ')) {
        try {
          const payload = await this.jwt.verifyAsync<{ sub: string; tier?: string; typ?: string }>(auth.slice('Bearer '.length));
          if (!payload.typ || payload.typ === 'access') {
            // `exactOptionalPropertyTypes` forbids `tier: undefined`, so only set it when known.
            user = payload.tier !== undefined
              ? { sub: payload.sub, tier: payload.tier }
              : { sub: payload.sub };
            req.user = user;
          }
        } catch {/* ignore — fall through to anon */}
      }
    }
    const tier = user?.tier ?? (user ? 'free' : 'anon');
    const id = user?.sub ?? this.clientIp(req);

    const limits: Limits = QUOTAS[tier] ?? QUOTAS.anon;
    const minKey = `ai:q:min:${tier}:${id}:${Math.floor(Date.now() / 60_000)}`;
    const dayKey = `ai:q:day:${tier}:${id}:${new Date().toISOString().slice(0, 10)}`;

    const perMin = await this.redis.incrTtl(minKey, 70);
    if (perMin > limits.perMin) {
      throw new HttpException({
        code: 'AI_RATE_LIMIT',
        message: 'Slow down — you have hit the per-minute AI limit.',
        retryAfterSeconds: 60 - (Date.now() % 60_000) / 1000,
        tier,
      }, HttpStatus.TOO_MANY_REQUESTS);
    }
    const perDay = await this.redis.incrTtl(dayKey, 86_400 + 60);
    if (perDay > limits.perDay) {
      throw new HttpException({
        code: 'AI_DAILY_CAP',
        message: 'Daily AI cap reached — upgrade for higher limits.',
        tier,
      }, 402);
    }
    return true;
  }

  private clientIp(req: { ip?: string; headers?: Record<string, string | string[]> }): string {
    return req.ip
      ?? (Array.isArray(req.headers?.['x-forwarded-for'])
          ? req.headers!['x-forwarded-for'][0]
          : req.headers?.['x-forwarded-for']?.split(',')[0]?.trim())
      ?? 'unknown';
  }
}

interface Limits { perMin: number; perDay: number }

/**
 * Declared as a typed object (not `Record<string, …>`) so that with
 * `noUncheckedIndexedAccess: true` the known keys resolve to non-optional
 * values. Unknown tiers fall through to `anon` in the lookup above.
 */
const QUOTAS = {
  anon:    { perMin: 5,  perDay: 100 },
  free:    { perMin: 10, perDay: 1000 },
  premium: { perMin: 60, perDay: 50_000 },
} satisfies Record<string, Limits> as { anon: Limits; free: Limits; premium: Limits } & Record<string, Limits | undefined>;
