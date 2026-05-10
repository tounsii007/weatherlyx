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
  shell)
    exec sh
    ;;
  *)
    echo "unknown mode: $mode (expected: api | migrate | worker-{health,alerts,push} | shell)" >&2
    exit 64
    ;;
esac
