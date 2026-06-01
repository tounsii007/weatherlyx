import { Body, Controller, Headers, HttpCode, Post, Req, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiExcludeEndpoint, ApiOperation, ApiTags } from '@nestjs/swagger';

import { JwtAuthGuard } from '../auth/jwt-auth.guard.js';

import { BillingService } from './billing.service.js';
import { CheckoutService } from './checkout.service.js';
import { RevenueCatService } from './revenuecat.service.js';

/**
 * Minimal structural type — we only read `rawBody` (set by the
 * content-type parser in main.ts) and `body` (the JSON-parsed copy).
 * Keeps us off the `fastify` runtime types, which aren't a direct dep.
 */
interface WebhookRequest { rawBody?: Buffer | string; body?: unknown }

/** JwtAuthGuard populates `user` for the authenticated checkout route. */
interface AuthedRequest { user?: { sub: string; tier?: string } }

/**
 * Stripe webhook receiver.
 *
 * The raw body is required for HMAC verification, so we read it via Fastify's
 * `rawBody` plumbing rather than the JSON-parsed `req.body`. AppModule wires
 * the rawBody plugin for this route.
 *
 * The webhook endpoints are excluded from Swagger (machine-to-machine), but the
 * user-facing checkout-session endpoint is documented.
 */
@ApiTags('billing')
@Controller('billing')
export class BillingController {
  constructor(
    private readonly svc: BillingService,
    private readonly rc: RevenueCatService,
    private readonly checkout: CheckoutService,
  ) {}

  /**
   * Start a Stripe Checkout for the premium plan. Auth required — the session
   * is tied to the calling user so the webhook can later upgrade the right
   * account. Returns the hosted Checkout URL for the client to redirect to.
   *
   * When Stripe isn't configured the service throws 503
   * `{ error:'billing_unconfigured' }` rather than crashing, so the frontend
   * can show a friendly "billing unavailable" state.
   */
  @Post('checkout-session')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Create a Stripe Checkout Session for the premium plan' })
  async checkoutSession(@Req() req: AuthedRequest): Promise<{ url: string }> {
    return this.checkout.createSession(req.user!.sub);
  }

  @Post('webhook')
  @HttpCode(200)
  @ApiExcludeEndpoint()
  async webhook(
    @Req() req: WebhookRequest,
    @Headers('stripe-signature') sig?: string,
  ) {
    const raw = typeof req.rawBody === 'string'
      ? req.rawBody
      : Buffer.isBuffer(req.rawBody)
        ? req.rawBody.toString('utf-8')
        : JSON.stringify(req.body ?? {});
    const event = this.svc.verify(raw, sig);
    const result = await this.svc.handle(event);
    return { ok: true, userId: result.userId, duplicate: result.duplicate };
  }

  /**
   * Mobile in-app-purchase events arrive via RevenueCat with a static
   * `Authorization: Bearer <secret>` header instead of an HMAC signature.
   * Constant-time compared inside the service.
   */
  @Post('revenuecat')
  @HttpCode(200)
  @ApiExcludeEndpoint()
  async revenuecat(
    @Headers('authorization') auth: string | undefined,
    @Body() body: unknown,
  ) {
    this.rc.verify(auth);
    const result = await this.rc.handle(body as never);
    return { ok: true, userId: result.userId, duplicate: result.duplicate };
  }
}
