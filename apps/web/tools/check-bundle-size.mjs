#!/usr/bin/env node
/**
 * First Load JS budget gate.
 *
 * The previous gate scraped the line `First Load JS shared by all  NN kB` out
 * of the `next build` stdout. Newer Next.js (Turbopack builds) no longer print
 * that per-route size table, so the grep matched nothing and the gate failed
 * closed on every PR ("Could not parse First Load JS size"). We now read the
 * sizes from `.next/build-manifest.json`, which Next always writes.
 *
 * "First Load JS shared by all" is the set of chunks every route loads up
 * front — Next tracks these as `rootMainFiles`. Polyfills are reported on a
 * separate line by Next and are NOT part of the "shared by all" figure, so we
 * exclude them here too (the budget is about the app code every page pays).
 *
 * Size is measured gzipped, matching how Next reports First Load JS and how the
 * bytes actually travel over the wire.
 *
 * Usage: pnpm --filter @weatherlyx/web run size
 *   SIZE_LIMIT_KB=130  (override budget; default 130)
 */
import { readFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { resolve, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const nextDir = resolve(here, '..', '.next');
const manifestPath = join(nextDir, 'build-manifest.json');

let manifest;
try {
  manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
} catch (err) {
  console.error(`Could not read ${manifestPath} — run \`next build\` first. (${err.message})`);
  process.exit(1);
}

const files = manifest.rootMainFiles ?? [];
if (files.length === 0) {
  console.error('build-manifest.json has no rootMainFiles — failing closed.');
  process.exit(1);
}

let gzipBytes = 0;
for (const f of files) {
  gzipBytes += gzipSync(readFileSync(join(nextDir, f))).length;
}

const sizeKb = gzipBytes / 1024;
const limitKb = Number(process.env.SIZE_LIMIT_KB ?? 130);

console.log(`First Load JS shared by all: ${sizeKb.toFixed(1)} kB gzip (budget ${limitKb} kB)`);

if (sizeKb > limitKb) {
  console.error(
    `::error::First Load JS shared by all is ${sizeKb.toFixed(1)} kB, over the ${limitKb} kB budget.`,
  );
  process.exit(1);
}
