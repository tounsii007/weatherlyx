import { Controller, Headers, HttpCode, Post, Req } from '@nestjs/common';
import { ApiExcludeController } from '@nestjs/swagger';
import type { FastifyRequest } from 'fastify';

import { BillingService } from './billing.service.js';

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
  constructor(private readonly svc: BillingService) {}

  @Post('webhook')
  @HttpCode(200)
  async webhook(
    @Req() req: FastifyRequest & { rawBody?: Buffer | string },
    @Headers('stripe-signature') sig?: string,
  ) {
    const raw = typeof req.rawBody === 'string'
      ? req.rawBody
      : Buffer.isBuffer(req.rawBody)
        ? req.rawBody.toString('utf-8')
        : JSON.stringify(req.body ?? {});
    const event = this.svc.verify(raw, sig);
    const userId = await this.svc.handle(event);
    return { ok: true, userId };
  }
}
