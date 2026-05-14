import 'reflect-metadata';

import { NestFactory } from '@nestjs/core';
import {
  FastifyAdapter,
  type NestFastifyApplication,
} from '@nestjs/platform-fastify';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { ValidationPipe, Logger } from '@nestjs/common';

import { AppModule } from './app.module.js';
import { buildLogger } from './common/logging/logger.js';
import { initSentry } from './common/sentry/sentry.bootstrap.js';

async function bootstrap() {
  initSentry();

  // Trust proxy is allowlisted to known reverse-proxy CIDRs to prevent
  // X-Forwarded-For spoofing — bypass attempts won't satisfy the rate limiter.
  const trustedProxies = parseTrustedProxies(process.env['TRUSTED_PROXIES']);
  const app = await NestFactory.create<NestFastifyApplication>(
    AppModule,
    new FastifyAdapter({
      trustProxy: trustedProxies,
      bodyLimit: 64 * 1024,
      // Enforce that fastify only believes XFF when the immediate hop is in our list.
      requestIdHeader: 'x-request-id',
      requestIdLogLabel: 'req_id',
    }),
    { bufferLogs: true },
  );

  // Pino with a redact list so PII never lands in logs at INFO+.
  app.useLogger(buildLogger());

  // Preserve the raw request body on every JSON request so the Stripe webhook
  // can verify the `Stripe-Signature` HMAC. Without this Fastify only exposes
  // the parsed body, and re-stringifying loses the byte-exact representation
  // Stripe signed.
  // Fastify's typing for `addContentTypeParser` has several overloads that don't
  // match this 3-arg form cleanly under exactOptionalPropertyTypes. We cast the
  // adapter to `any` only for this single call — the parser itself is fully typed.
  type ParserDone = (err: Error | null, parsed?: unknown) => void;
  type RequestWithRaw = { rawBody?: Buffer };
  const fastify = app.getHttpAdapter().getInstance() as unknown as {
    addContentTypeParser: (
      contentType: string,
      opts: { parseAs: 'buffer' | 'string' },
      parser: (req: RequestWithRaw, body: Buffer, done: ParserDone) => void,
    ) => void;
  };
  fastify.addContentTypeParser(
    'application/json',
    { parseAs: 'buffer' },
    (req, body, done) => {
      req.rawBody = body;
      if (body.length === 0) return done(null, {});
      try {
        done(null, JSON.parse(body.toString('utf-8')));
      } catch (err) {
        done(err as Error);
      }
    },
  );

  const corsOrigins = (process.env['CORS_ORIGINS'] ?? 'http://localhost:3000')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  app.enableCors({ origin: corsOrigins, credentials: true });

  app.setGlobalPrefix('v1');
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
      transformOptions: { enableImplicitConversion: true },
    }),
  );

  try {
    const cfg = new DocumentBuilder()
      .setTitle('WeatherlyX API')
      .setDescription('Multi-provider weather aggregation, places, alerts, AI summaries.')
      .setVersion('1.0')
      .addBearerAuth()
      .build();
    const doc = SwaggerModule.createDocument(app, cfg);
    SwaggerModule.setup('docs', app, doc, {
      swaggerOptions: { persistAuthorization: true },
    });
  } catch (err) {
    Logger.warn(`Swagger UI disabled: ${(err as Error).message}`, 'Bootstrap');
  }

  await app.listen(Number(process.env['PORT'] ?? 4000), '0.0.0.0');
  Logger.log(`WeatherlyX API listening on :${process.env['PORT'] ?? 4000}`, 'Bootstrap');
}

/**
 * Returns either an explicit CIDR list or `false` (treat all hops as untrusted).
 * Avoid `true` in production — it lets every client spoof X-Forwarded-For.
 *
 * Examples:
 *   TRUSTED_PROXIES=loopback           → fastify allows 127.0.0.1, ::1
 *   TRUSTED_PROXIES=10.0.0.0/8,172.16.0.0/12   → private LAN
 *   TRUSTED_PROXIES=cloudflare         → expanded to the published CF CIDRs
 */
function parseTrustedProxies(input?: string): string[] | boolean {
  if (!input) return false;
  const v = input.trim();
  if (v === 'true') {
    Logger.warn('TRUSTED_PROXIES=true is dangerous in prod — use a CIDR list', 'Bootstrap');
    return true;
  }
  if (v === 'cloudflare') {
    return [
      '173.245.48.0/20', '103.21.244.0/22', '103.22.200.0/22', '103.31.4.0/22',
      '141.101.64.0/18', '108.162.192.0/18', '190.93.240.0/20', '188.114.96.0/20',
      '197.234.240.0/22', '198.41.128.0/17', '162.158.0.0/15', '104.16.0.0/13',
      '104.24.0.0/14', '172.64.0.0/13', '131.0.72.0/22',
    ];
  }
  return v.split(',').map((s) => s.trim()).filter(Boolean);
}

bootstrap().catch((err) => {
  // eslint-disable-next-line no-console
  console.error('fatal bootstrap error', err);
  process.exit(1);
});
