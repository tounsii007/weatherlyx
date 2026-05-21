import type { CanActivate, ExecutionContext } from '@nestjs/common';
import { Injectable, UnauthorizedException } from '@nestjs/common';
// Reflector must be a value import, not a type-only import: NestJS DI reads
// the runtime constructor metadata to resolve the injection, and a type-only
// symbol is erased to `undefined` at runtime → "Nest can't resolve dependencies".
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';

export const PUBLIC = Symbol('PUBLIC');
export const PREMIUM = Symbol('PREMIUM');

/**
 * JWT guard with three tiers:
 *   - @SetMetadata(PUBLIC, true) — no auth required
 *   - default                    — valid access token required (any tier)
 *   - @SetMetadata(PREMIUM, true) — token must include `tier === 'premium'`
 *
 * Rejects:
 *   - missing/invalid token
 *   - revoked refresh-derived sessions (we don't bother — short access TTL covers it)
 */
@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(
    private readonly jwt: JwtService,
    private readonly reflector: Reflector,
  ) {}

  async canActivate(ctx: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean>(PUBLIC, [
      ctx.getHandler(),
      ctx.getClass(),
    ]);
    if (isPublic) return true;

    const req = ctx.switchToHttp().getRequest();
    const auth = req.headers['authorization'];
    if (typeof auth !== 'string' || !auth.startsWith('Bearer ')) {
      throw new UnauthorizedException();
    }
    const token = auth.slice('Bearer '.length);
    let payload: { sub: string; typ?: string; tier?: string };
    try {
      payload = await this.jwt.verifyAsync(token);
    } catch {
      throw new UnauthorizedException();
    }
    if (payload.typ && payload.typ !== 'access') {
      throw new UnauthorizedException('wrong token type');
    }

    const requiresPremium = this.reflector.getAllAndOverride<boolean>(PREMIUM, [
      ctx.getHandler(),
      ctx.getClass(),
    ]);
    if (requiresPremium && payload.tier !== 'premium') {
      throw new UnauthorizedException('premium required');
    }

    req.user = payload;
    return true;
  }
}
