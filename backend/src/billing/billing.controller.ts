import { Body, Controller, Headers, HttpCode, Post, Req } from '@nestjs/common';
import { ApiExcludeController } from '@nestjs/swagger';

import { BillingService } from './billing.service.js';
import { RevenueCatService } from './revenuecat.service.js';

/**
 * Minimal structural type — we only read `rawBody` (set by the
 * content-type parser in main.ts) and `body` (the JSON-parsed copy).
 * Keeps us off the `fastify` runtime types, which aren't a direct dep.
 */
interface WebhookRequest { rawBody?: Buffer | string; body?: unknown }

/**
 * Stripe webhook receiver.
 *
 * The raw body is required for HMAC verification, so we read it via Fastify's
 * `rawBody` plumbing rather than the JSON-parsed `req.body`. AppModule wires
 * the rawBody plugin for this route.
 *
 * Excluded from Swagger because it is not a user-facing endpoint.
 */
@ApiExcludeController()
@Controller('billing')
export class BillingController {
  constructor(
    private readonly svc: BillingService,
    private readonly rc: RevenueCatService,
  ) {}

  @Post('webhook')
  @HttpCode(200)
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
  async revenuecat(
    @Headers('authorization') auth: string | undefined,
    @Body() body: unknown,
  ) {
    this.rc.verify(auth);
    const result = await this.rc.handle(body as never);
    return { ok: true, userId: result.userId, duplicate: result.duplicate };
  }
}
