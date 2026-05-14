/**
 * OTel bootstrap. Loaded via `--require` in the start script BEFORE the rest of
 * the app, so auto-instrumentation can patch HTTP / Postgres / Redis at module
 * load time.
 *
 * If OTEL_EXPORTER_OTLP_ENDPOINT is unset we no-op — keeps dev environments quiet.
 */
import { getNodeAutoInstrumentations } from '@opentelemetry/auto-instrumentations-node';
import { OTLPTraceExporter } from '@opentelemetry/exporter-trace-otlp-http';
import { NodeSDK } from '@opentelemetry/sdk-node';

if (process.env.OTEL_EXPORTER_OTLP_ENDPOINT) {
  const sdk = new NodeSDK({
    serviceName: process.env.OTEL_SERVICE_NAME ?? 'weatherlyx-backend',
    traceExporter: new OTLPTraceExporter(),
    instrumentations: [getNodeAutoInstrumentations({
      // Disable noisy fs spans
      '@opentelemetry/instrumentation-fs': { enabled: false },
    })],
  });
  sdk.start();
  // Graceful shutdown so traces flush
  for (const sig of ['SIGTERM', 'SIGINT'] as const) {
    process.once(sig, async () => {
      try { await sdk.shutdown(); } catch {/* ignore */}
      process.exit(0);
    });
  }
}
