#!/usr/bin/env node
/* eslint-disable no-console */
/**
 * One-shot importer for GeoNames `cities1000.zip` (cities ≥ 1000 population).
 * Run once locally; in CI use the dump committed to a release artifact.
 *
 * Usage:
 *   pnpm --filter @weatherlyx/backend run places:import path/to/cities1000.txt
 */
import { createReadStream } from 'node:fs';
import { createInterface } from 'node:readline/promises';

import postgres from 'postgres';

const file = process.argv[2];
if (!file) { console.error('usage: places:import <cities1000.txt>'); process.exit(1); }

const url = process.env['DATABASE_URL'];
if (!url) { console.error('DATABASE_URL not set'); process.exit(1); }
const sql = postgres(url);

await sql`CREATE EXTENSION IF NOT EXISTS postgis`;
await sql`CREATE EXTENSION IF NOT EXISTS pg_trgm`;

const rl = createInterface({ input: createReadStream(file, { encoding: 'utf8' }) });
let n = 0;
const batch: unknown[][] = [];
const FLUSH = 1000;

const flush = async () => {
  if (batch.length === 0) return;
  await sql`INSERT INTO places ${sql(batch as never, 'id','name','ascii_name','country_code','admin1','admin2','population','feature_class','feature_code','geom','timezone','popularity')}
            ON CONFLICT (id) DO NOTHING`;
  batch.length = 0;
};

for await (const line of rl) {
  // GeoNames TSV columns: geonameid, name, asciiname, alternatenames, latitude, longitude,
  // feature class, feature code, country code, cc2, admin1 code, admin2 code, admin3, admin4,
  // population, elevation, dem, timezone, modification date
  const cols = line.split('\t');
  if (cols.length < 19) continue;
  const id = Number(cols[0]);
  const name = cols[1];
  const ascii = cols[2];
  const lat = Number(cols[4]);
  const lon = Number(cols[5]);
  const fc = cols[6];
  const fcd = cols[7];
  const cc = cols[8];
  const admin1 = cols[10] || null;
  const admin2 = cols[11] || null;
  const pop = Number(cols[14]) || null;
  const tz = cols[17] || 'UTC';
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) continue;

  batch.push([
    id, name, ascii, cc, admin1, admin2, pop, fc, fcd,
    sql.unsafe(`ST_SetSRID(ST_MakePoint(${lon}, ${lat}),4326)::geography`),
    tz, pop ?? 0,
  ]);
  if (batch.length >= FLUSH) {
    await flush();
    n += FLUSH;
    if (n % 10_000 === 0) console.log(`imported ${n}`);
  }
}
await flush();
n += batch.length;

console.log(`done — ${n} rows`);
await sql.end();
