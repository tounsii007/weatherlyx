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
    const req = ctx.switchToHttp().getRequest();

    const isPublic = this.reflector.getAllAndOverride<boolean>(PUBLIC, [
      ctx.getHandler(),
      ctx.getClass(),
    ]);
    if (isPublic) {
      // Best-effort identity on public routes: if a valid bearer token is
      // present, populate `req.user` so downstream guards (e.g. PremiumGuard)
      // and handlers can read the caller's tier. A missing or invalid token is
      // simply ignored here — the route stays public either way.
      await this.attachUserIfPresent(req);
      return true;
    }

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

  /**
   * Parse a bearer token if one is present and valid, attaching the payload to
   * `req.user`. Never throws — used on public routes where auth is optional but
   * a recognised identity (and its tier) is still useful downstream.
   */
  private async attachUserIfPresent(req: {
    headers: Record<string, unknown>;
    user?: unknown;
  }): Promise<void> {
    const auth = req.headers['authorization'];
    if (typeof auth !== 'string' || !auth.startsWith('Bearer ')) return;
    try {
      const payload = await this.jwt.verifyAsync<{ sub: string; typ?: string; tier?: string }>(
        auth.slice('Bearer '.length),
      );
      if (payload.typ && payload.typ !== 'access') return;
      req.user = payload;
    } catch {
      // Invalid/expired token on a public route → stay anonymous.
    }
  }
}
