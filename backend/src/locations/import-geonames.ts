#!/usr/bin/env node
/* eslint-disable no-console */
/**
 * GeoNames `cities*.txt` importer using Postgres COPY FROM STDIN.
 *
 * Why COPY: 140k rows via INSERT ... VALUES would take 10-15 minutes and bloat
 * WAL. COPY streams the rows in a single statement and finishes in seconds.
 *
 * Usage:
 *   pnpm --filter @weatherlyx/backend run places:import path/to/cities1000.txt
 */
import { createReadStream } from 'node:fs';
import { createInterface } from 'node:readline/promises';
import { pipeline } from 'node:stream/promises';
import { Readable } from 'node:stream';

import pg from 'pg';
import { from as copyFrom } from 'pg-copy-streams';

const file = process.argv[2];
if (!file) {
  console.error('usage: places:import <cities*.txt>');
  process.exit(1);
}

const url = process.env['DATABASE_URL'];
if (!url) {
  console.error('DATABASE_URL not set');
  process.exit(1);
}

const client = new pg.Client({ connectionString: url });
await client.connect();

await client.query(`CREATE EXTENSION IF NOT EXISTS postgis`);
await client.query(`CREATE EXTENSION IF NOT EXISTS pg_trgm`);

// TEMP staging table — COPY into it, then INSERT...SELECT into places with the
// PostGIS geography expression applied. This avoids having to encode WKB in the
// COPY stream.
await client.query(`
  CREATE TEMP TABLE staging_places (
    id BIGINT, name TEXT, ascii_name TEXT, lat DOUBLE PRECISION, lon DOUBLE PRECISION,
    feature_class CHAR(1), feature_code TEXT, country_code CHAR(2),
    admin1 TEXT, admin2 TEXT, population INTEGER, timezone TEXT
  ) ON COMMIT DROP
`);

console.log('streaming COPY from', file);
await client.query('BEGIN');

const sink = client.query(copyFrom(`
  COPY staging_places (id, name, ascii_name, lat, lon, feature_class, feature_code,
                       country_code, admin1, admin2, population, timezone)
  FROM STDIN
  WITH (FORMAT text, DELIMITER E'\\t', NULL '')
`));

const fileIn = createReadStream(file, { encoding: 'utf8' });
const lines = createInterface({ input: fileIn, crlfDelay: Infinity });

let count = 0;
const reader = Readable.from(transform(lines, () => count++));
await pipeline(reader, sink);
console.log(`COPY done — ${count} rows in staging`);

const merged = await client.query(`
  INSERT INTO places (id, name, ascii_name, country_code, admin1, admin2,
                      population, feature_class, feature_code, geom, timezone, popularity)
  SELECT id, name, ascii_name, country_code, admin1, admin2,
         population, feature_class, feature_code,
         ST_SetSRID(ST_MakePoint(lon, lat), 4326)::geography,
         COALESCE(NULLIF(timezone, ''), 'UTC'),
         COALESCE(population, 0)
    FROM staging_places
   WHERE lat BETWEEN -90 AND 90 AND lon BETWEEN -180 AND 180
  ON CONFLICT (id) DO UPDATE SET
    name = EXCLUDED.name,
    ascii_name = EXCLUDED.ascii_name,
    country_code = EXCLUDED.country_code,
    admin1 = EXCLUDED.admin1,
    admin2 = EXCLUDED.admin2,
    population = EXCLUDED.population,
    feature_class = EXCLUDED.feature_class,
    feature_code = EXCLUDED.feature_code,
    geom = EXCLUDED.geom,
    timezone = EXCLUDED.timezone,
    popularity = EXCLUDED.popularity
`);
await client.query('COMMIT');
console.log(`merged ${merged.rowCount} into places`);

await client.end();

async function* transform(lines: AsyncIterable<string>, tick: () => void) {
  for await (const line of lines) {
    const cols = line.split('\t');
    if (cols.length < 19) continue;
    const id = cols[0];
    const lat = cols[4]!;
    const lon = cols[5]!;
    if (!id || !lat || !lon) continue;
    const out = [
      id,
      cleanText(cols[1] ?? ''),
      cleanText(cols[2] ?? ''),
      lat,
      lon,
      cols[6] ?? '',
      cols[7] ?? '',
      cols[8] ?? '',
      cleanText(cols[10] ?? ''),
      cleanText(cols[11] ?? ''),
      cols[14] ?? '',
      cols[17] ?? '',
    ];
    tick();
    yield out.join('\t') + '\n';
  }
}

function cleanText(s: string): string {
  return s
    .replaceAll('\\', '\\\\')
    .replaceAll('\n', ' ')
    .replaceAll('\r', ' ')
    .replaceAll('\t', ' ');
}
