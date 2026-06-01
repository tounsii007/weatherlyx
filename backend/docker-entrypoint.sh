#!/usr/bin/env sh
# Single image, multiple entrypoints — selected by the first arg.
#
# Why this exists: the API server, the BullMQ workers and the migration runner
# all share the same dist/ output. Building one image keeps the registry small
# and means a single `docker compose build` covers everything.

set -eu

mode="${1:-${WORKER:-${MIGRATE:+migrate}}}"
mode="${mode:-api}"

case "$mode" in
  api)
    exec node --require ./dist/common/tracing/instrument.js dist/main.js
    ;;
  migrate)
    exec node dist/db/migrate.js
    ;;
  worker-health|health)
    exec node dist/workers/provider-health.worker.js
    ;;
  worker-alerts|alerts)
    exec node dist/workers/alerts-ingest.worker.js
    ;;
  worker-push|push)
    exec node dist/workers/push-fanout.worker.js
    ;;
  worker-daily|daily)
    exec node dist/workers/daily-summary.worker.js
    ;;
  worker-rain|rain)
    exec node dist/workers/rain-start.worker.js
    ;;
  worker-tempswing|tempswing)
    exec node dist/workers/temp-swing.worker.js
    ;;
  seed-places)
    # One-shot bootstrap: populate the `places` table from Geonames'
    # cities1000.zip. Skipped when the table already has plenty of rows so
    # a `docker compose up` after fresh checkout is fast, and re-running
    # the service does nothing.
    #
    # SEED_PLACES_URL can override the source (e.g. for offline tests).
    : "${SEED_PLACES_URL:=https://download.geonames.org/export/dump/cities1000.zip}"
    : "${SEED_PLACES_MIN_ROWS:=5000}"

    COUNT="$(node -e "
      import('postgres').then(async ({default:postgres}) => {
        const sql = postgres(process.env.DATABASE_URL, { max: 1 });
        const r = await sql\`SELECT COUNT(*)::int AS n FROM places\`;
        console.log(r[0].n);
        await sql.end();
      }).catch(() => { console.log('0'); });
    ")"
    if [ "${COUNT:-0}" -ge "$SEED_PLACES_MIN_ROWS" ]; then
      echo "places already seeded ($COUNT rows ≥ $SEED_PLACES_MIN_ROWS) — skipping"
      exit 0
    fi
    echo "places table has $COUNT rows — seeding from $SEED_PLACES_URL"

    cd /tmp
    rm -f cities1000.zip cities1000.txt
    curl -fsSL "$SEED_PLACES_URL" -o cities1000.zip
    echo "extracting cities1000.txt …"
    unzip -p cities1000.zip cities1000.txt > cities1000.txt
    rm -f cities1000.zip

    exec node /app/dist/locations/import-geonames.js /tmp/cities1000.txt
    ;;
  shell)
    exec sh
    ;;
  *)
    echo "unknown mode: $mode (expected: api | migrate | seed-places | worker-{health,alerts,push,daily,rain,tempswing} | shell)" >&2
    exit 64
    ;;
esac
