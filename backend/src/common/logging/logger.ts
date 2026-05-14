import type { LoggerService } from '@nestjs/common';
import { pino, type Logger as PinoLogger, stdTimeFunctions } from 'pino';

/**
 * Pino-backed Nest logger with PII scrubbing.
 *
 * Anything matching the redact paths is replaced with `[Redacted]` before the
 * log line is serialized. We err on the side of paranoid — adding a path here
 * costs almost nothing and avoids accidental leaks.
 */
const REDACT_PATHS = [
  // headers
  'req.headers.authorization',
  'req.headers.cookie',
  'req.headers["set-cookie"]',
  'req.headers["x-firebase-appcheck"]',
  'req.headers["x-api-key"]',
  'res.headers["set-cookie"]',
  // body fields commonly carrying PII
  '*.password', '*.passwordConfirm', '*.password_hash',
  '*.token', '*.refreshToken', '*.accessToken', '*.apiKey', '*.secret',
  '*.email', '*.emailAddress',
  '*.fcm_token', '*.pushToken',
  // user-identifying coords — keep at TRACE if needed
  '*.lat', '*.lon',
];

export function buildLogger(): LoggerService {
  const isProd = process.env['NODE_ENV'] === 'production';
  const level = process.env['LOG_LEVEL'] ?? (isProd ? 'info' : 'debug');
  const opts: Parameters<typeof pino>[0] = {
    level,
    redact: { paths: REDACT_PATHS, censor: '[Redacted]' },
    formatters: {
      level: (label: string) => ({ level: label }),
    },
    timestamp: stdTimeFunctions.isoTime,
  };
  if (!isProd) (opts as { transport?: unknown }).transport = { target: 'pino-pretty' };
  const base = pino(opts) as unknown as PinoLogger;
  return new PinoNestLogger(base);
}

class PinoNestLogger implements LoggerService {
  constructor(private readonly logger: PinoLogger) {}
  log(message: unknown, ...optional: unknown[]) { this.logger.info({ ctx: optional[0] }, String(message)); }
  warn(message: unknown, ...optional: unknown[]) { this.logger.warn({ ctx: optional[0] }, String(message)); }
  error(message: unknown, ...optional: unknown[]) { this.logger.error({ ctx: optional[0], stack: optional[1] }, String(message)); }
  debug(message: unknown, ...optional: unknown[]) { this.logger.debug({ ctx: optional[0] }, String(message)); }
  verbose(message: unknown, ...optional: unknown[]) { this.logger.trace({ ctx: optional[0] }, String(message)); }
}
