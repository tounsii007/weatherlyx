#!/usr/bin/env node
/* eslint-disable no-console */
import { readdirSync, readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

import postgres from 'postgres';

const here = dirname(fileURLToPath(import.meta.url));
const migrationsDir = join(here, '..', '..', 'db', 'migrations');

const url = process.env['DATABASE_URL'];
if (!url) { console.error('DATABASE_URL not set'); process.exit(1); }
const sql = postgres(url);

await sql`
  CREATE TABLE IF NOT EXISTS schema_migrations (
    name TEXT PRIMARY KEY,
    applied_at TIMESTAMPTZ NOT NULL DEFAULT now()
  )
`;

const applied = new Set(
  (await sql`SELECT name FROM schema_migrations`).map((r) => r['name'] as string),
);

const files = readdirSync(migrationsDir).filter((f) => f.endsWith('.sql')).sort();
for (const f of files) {
  if (applied.has(f)) {
    console.log(`✓ already applied ${f}`);
    continue;
  }
  const stmt = readFileSync(join(migrationsDir, f), 'utf8');
  console.log(`→ applying ${f}`);
  await sql.unsafe(stmt);
  await sql`INSERT INTO schema_migrations (name) VALUES (${f})`;
}

await sql.end();
console.log('done.');
