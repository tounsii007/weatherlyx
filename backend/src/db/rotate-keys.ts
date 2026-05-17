#!/usr/bin/env node
/**
 * Provider-API-key rotation helper.
 *
 * Use case: someone leaks a key on the wire, or the quarterly key rotation
 * window comes due. We need to (a) drop the old key from prod env, (b)
 * push the new key into the running containers, and (c) confirm every
 * provider's `health()` reports `ok: true` against the new credential.
 *
 * This script doesn't touch your secrets store (1Password, AWS Secrets
 * Manager, Doppler — pick one). It assumes the new keys are already
 * loaded into the process environment by your secret manager's exec
 * wrapper, and just queries every provider's health endpoint so the rest
 * of the rollout is a one-glance Y/N.
 *
 * Usage:
 *   node --import tsx backend/src/db/rotate-keys.ts
 *
 *   # Or, gated on a specific provider:
 *   PROVIDER=weatherapi node --import tsx backend/src/db/rotate-keys.ts
 *
 * The intentional non-feature: we never log the actual key. The bare
 * minimum a leaked secret needs is a low-friction way to confirm
 * rotation; printing the key defeats that.
 */

import 'reflect-metadata';

import { NestFactory } from '@nestjs/core';

import { AppModule } from '../app.module.js';
import { ProviderRouterService } from '../providers/provider-router.service.js';
import { WeatherProvider } from '../providers/provider.interface.js';

async function main() {
  const app = await NestFactory.createApplicationContext(AppModule, { logger: ['error', 'warn'] });
  try {
    const providers = app.get<WeatherProvider[]>('WEATHER_PROVIDERS');
    const router = app.get(ProviderRouterService);
    const target = (process.env['PROVIDER'] ?? '').toLowerCase();
    const filtered = target ? providers.filter((p) => p.name === target) : providers;
    if (filtered.length === 0) {
      console.error(`no providers match PROVIDER=${target || '<all>'}`);
      process.exit(2);
    }

    // Operator-facing stdout. `process.stdout.write` instead of console.log
    // so the no-console rule (which permits warn/error but not log) stays
    // on for the rest of the codebase.
    const out = (s: string) => process.stdout.write(s + '\n');

    let ok = true;
    for (const p of filtered) {
      const health = await p.health().catch((e) => ({ ok: false, p95Ms: 0, errorRate: 1, error: (e as Error).message }));
      const status = health.ok ? 'PASS' : 'FAIL';
      const extra = 'error' in health && health.error ? ` (${health.error})` : '';
      out(`${status}\t${p.name.padEnd(20)}\tp95=${health.p95Ms}ms\terr=${(health.errorRate * 100).toFixed(1)}%${extra}`);
      if (!health.ok) ok = false;
    }

    if (target) {
      const states = router.breakerStates().filter((b) => b.name === target);
      if (states.length > 0) {
        out('---');
        out(`breaker(${target}): ${states[0]?.state} (reopensInMs=${states[0]?.reopensInMs})`);
      }
    }
    process.exit(ok ? 0 : 1);
  } finally {
    await app.close().catch(() => {/* ignore */});
  }
}

main().catch((err) => {
  console.error('rotate-keys failed:', (err as Error).message);
  process.exit(1);
});
