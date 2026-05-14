#!/usr/bin/env node
/**
 * Rasterize SVG icon sources into PWA-required PNG sizes.
 *
 * Modern browsers happily accept SVG icons in `manifest.webmanifest`, but
 * iOS Safari and a handful of installers still want concrete PNG files for the
 * home-screen tile and splash. We keep the canonical artwork in SVG and emit
 * 192/512/maskable-512 PNGs whenever the SVG changes.
 *
 * Usage: pnpm --filter @weatherlyx/web run build:icons
 * Requires `sharp` (lazy-loaded so devs without it can still run the rest of CI).
 */
import { readFile, writeFile } from 'node:fs/promises';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const publicDir = resolve(here, '..', 'public', 'icons');

const variants = [
  { src: 'icon.svg',     out: 'icon-192.png',     size: 192 },
  { src: 'icon.svg',     out: 'icon-512.png',     size: 512 },
  { src: 'maskable.svg', out: 'maskable-512.png', size: 512 },
];

let sharp;
try {
  ({ default: sharp } = await import('sharp'));
} catch {
  console.error('sharp is not installed. Run: pnpm add -D sharp');
  process.exit(2);
}

for (const v of variants) {
  const svg = await readFile(resolve(publicDir, v.src));
  const png = await sharp(svg, { density: 384 }).resize(v.size, v.size).png({ compressionLevel: 9 }).toBuffer();
  await writeFile(resolve(publicDir, v.out), png);
  console.log(`✓ ${v.out} (${v.size}×${v.size})`);
}
