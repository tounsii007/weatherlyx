import { trace, SpanStatusCode, type Tracer } from '@opentelemetry/api';

/**
 * Helper that wraps an async callback in an OTel span. We bake provider name
 * and request country into span attributes so traces in Honeycomb/Tempo can be
 * filtered by provider — this is what catches "open-meteo got slow in EU but
 * not US" without staring at 100k log lines.
 */
const TRACER_NAME = 'weatherlyx-backend';

export function getTracer(): Tracer {
  return trace.getTracer(TRACER_NAME);
}

export async function span<T>(
  name: string,
  attrs: Record<string, string | number | boolean | undefined>,
  fn: () => Promise<T>,
): Promise<T> {
  const tracer = getTracer();
  return tracer.startActiveSpan(name, async (s) => {
    for (const [k, v] of Object.entries(attrs)) {
      if (v !== undefined) s.setAttribute(k, v);
    }
    try {
      const out = await fn();
      s.setStatus({ code: SpanStatusCode.OK });
      return out;
    } catch (err) {
      s.recordException(err as Error);
      s.setStatus({ code: SpanStatusCode.ERROR, message: (err as Error).message });
      throw err;
    } finally {
      s.end();
    }
  });
}
