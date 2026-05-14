#!/usr/bin/env node
// Validates that every locale file has the same key set as en.json.
// Exits non-zero on any drift, blocking CI.
import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const localesDir = join(here, '..', 'src', 'locales');

const flat = (obj, prefix = '') =>
  Object.entries(obj).flatMap(([k, v]) =>
    typeof v === 'object' && v !== null ? flat(v, `${prefix}${k}.`) : [`${prefix}${k}`]
  );

const en = JSON.parse(readFileSync(join(localesDir, 'en.json'), 'utf8'));
const expected = new Set(flat(en));
let bad = 0;

for (const f of readdirSync(localesDir).filter((f) => f.endsWith('.json') && f !== 'en.json')) {
  const obj = JSON.parse(readFileSync(join(localesDir, f), 'utf8'));
  const got = new Set(flat(obj));
  const missing = [...expected].filter((k) => !got.has(k));
  const extra   = [...got].filter((k) => !expected.has(k));
  if (missing.length || extra.length) {
    bad++;
    console.error(`\n${f}`);
    if (missing.length) console.error('  missing:', missing.join(', '));
    if (extra.length)   console.error('  extra:  ', extra.join(', '));
  }
}
process.exit(bad ? 1 : 0);
