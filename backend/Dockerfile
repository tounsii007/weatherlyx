# Multi-stage build for the NestJS backend.
#
# The same image is reused for three runtime modes — the difference is which
# Node entrypoint the container starts:
#   - default (CMD)               → API server (`dist/main.js`)
#   - WORKER=health  (env)        → provider health worker
#   - WORKER=alerts  (env)        → alerts ingest worker
#   - WORKER=push    (env)        → push fanout worker (severe-weather alerts)
#   - WORKER=daily   (env)        → daily-summary sender worker
#   - WORKER=rain    (env)        → rain-start sender worker
#   - MIGRATE=true   (env)        → one-shot DB migration, then exit
#
# The dispatch happens in `docker-entrypoint.sh` so adding a new worker is a
# single line in the case statement instead of a new image.

# --- build stage ---
FROM node:26-bookworm-slim AS build
WORKDIR /repo

# Node 25+ no longer bundles Corepack in the official images, so install it
# explicitly before enabling it (otherwise `corepack: not found`, exit 127).
RUN npm install -g corepack@latest \
 && corepack enable && corepack prepare pnpm@9.12.0 --activate

# Copy lockfile + workspace manifests first for layer caching
COPY pnpm-workspace.yaml package.json tsconfig.base.json ./
COPY backend/package.json backend/tsconfig.json backend/nest-cli.json ./backend/
COPY packages ./packages
RUN pnpm install --no-frozen-lockfile

# Copy sources and build
COPY backend ./backend
RUN pnpm --filter @weatherlyx/shared build \
 && pnpm --filter @weatherlyx/backend build

# Prune dev deps and copy the dist output for runtime
RUN pnpm --filter @weatherlyx/backend deploy --prod /pruned

# Ensure built shared package is shipped (deploy copies dist via package.json files field)

# --- runtime stage ---
FROM node:26-bookworm-slim AS runtime
WORKDIR /app
ENV NODE_ENV=production
ENV NODE_OPTIONS=--enable-source-maps

# tini gives us proper PID-1 signal handling so SIGTERM gracefully shuts the
# Nest app, BullMQ workers and Postgres pool.
#
# curl + unzip are needed by the one-shot `seed-places` mode that downloads
# geonames cities1000.zip on first start. Adds ~5 MB to the final image —
# the alternative (bundling a JS zip lib in node_modules) costs about the
# same and is harder to debug.
#
# ca-certificates is required for curl to validate the HTTPS download — the
# node:*-bookworm-slim base ships no system CA bundle, so without it `curl`
# to download.geonames.org fails the TLS handshake immediately with exit 77
# (CURLE_SSL_CACERT_BADFILE) and the seeder never starts. (Node's own fetch
# uses its bundled CA store, so the API itself worked and masked this.)
RUN apt-get update && apt-get install -y --no-install-recommends tini curl unzip ca-certificates \
 && rm -rf /var/lib/apt/lists/* \
 && groupadd -g 10001 app && useradd -u 10001 -g 10001 -m -s /usr/sbin/nologin app

COPY --from=build --chown=app:app /pruned ./
COPY --chown=app:app backend/db/migrations ./db/migrations
COPY --chown=app:app backend/docker-entrypoint.sh /usr/local/bin/docker-entrypoint
RUN chmod +x /usr/local/bin/docker-entrypoint

USER app
EXPOSE 4000

HEALTHCHECK --interval=30s --timeout=3s --start-period=10s --retries=3 \
  CMD node -e "if (process.env.WORKER) { process.exit(0); } else { fetch('http://127.0.0.1:4000/v1/health').then(r=>r.ok?process.exit(0):process.exit(1)).catch(()=>process.exit(1)); }"

ENTRYPOINT ["tini", "--", "docker-entrypoint"]
CMD ["api"]
