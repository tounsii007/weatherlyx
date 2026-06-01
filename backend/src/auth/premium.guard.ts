import type { CanActivate, ExecutionContext } from '@nestjs/common';
import { HttpException, Injectable } from '@nestjs/common';

/**
 * Feature-flagged premium gate.
 *
 * Runs *after* {@link JwtAuthGuard} in the guard chain, so `req.user` is already
 * populated when a valid bearer token was presented (the JWT guard parses the
 * token opportunistically even on `@Public()` routes — see its public branch).
 *
 * Behaviour is controlled by the `PREMIUM_ENFORCED` env flag:
 *
 *   - `PREMIUM_ENFORCED` unset or `'false'` (the default) → **open**. Every
 *     caller is allowed through, anonymous included. This preserves the
 *     product's launch behaviour where premium endpoints are free for all,
 *     so flipping the guard in does not break any existing flow.
 *
 *   - `PREMIUM_ENFORCED='true'` → **enforced**. The caller must have a premium
 *     tier (`req.user.tier === 'premium'`). Anyone else — free tier or
 *     anonymous — is rejected with HTTP 402 Payment Required and a compact
 *     `{ error: 'premium_required' }` body the clients key their paywall off.
 *
 * We read the flag per-request (not once at construction) so tests and
 * runtime config toggles take effect immediately without a process restart.
 */
@Injectable()
export class PremiumGuard implements CanActivate {
  /** True when the env flag is exactly the string 'true' (case-insensitive). */
  static isEnforced(): boolean {
    return (process.env['PREMIUM_ENFORCED'] ?? 'false').toLowerCase() === 'true';
  }

  canActivate(ctx: ExecutionContext): boolean {
    // Flag off → open access, exactly as before this guard existed.
    if (!PremiumGuard.isEnforced()) return true;

    const req = ctx.switchToHttp().getRequest<{ user?: { tier?: string } }>();
    if (req.user?.tier === 'premium') return true;

    // 402 Payment Required — the canonical "you must pay for this" status.
    // Nest has no dedicated exception class for 402, so we throw a raw
    // HttpException with the agreed machine-readable body the clients key
    // their paywall off.
    throw new HttpException({ error: 'premium_required' }, 402);
  }
}
