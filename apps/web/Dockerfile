# Multi-stage build for the Next.js web app.
#
# We use the `standalone` output mode (configured in next.config.mjs), which
# emits a fully self-contained server bundle in `.next/standalone`. The runtime
# image has no node_modules — this gives us ~50 MB final image size and clean
# read-only file-system semantics.
#
# Build context is the repo root so workspace packages can be resolved.

# ---------- 1. install ----------
FROM node:20-bookworm-slim AS deps
WORKDIR /repo
RUN corepack enable && corepack prepare pnpm@9.12.0 --activate

# Copy lockfile + workspace manifests for cache-friendly layering
COPY pnpm-workspace.yaml package.json tsconfig.base.json ./
COPY apps/web/package.json ./apps/web/
COPY backend/package.json ./backend/
COPY packages ./packages
RUN pnpm install --frozen-lockfile


# ---------- 2. build ----------
FROM deps AS build
WORKDIR /repo
COPY apps/web ./apps/web
RUN pnpm --filter @weatherlyx/web build


# ---------- 3. runtime ----------
FROM node:20-bookworm-slim AS runtime
WORKDIR /app

ENV NODE_ENV=production
ENV PORT=3000
ENV HOSTNAME=0.0.0.0
ENV NEXT_TELEMETRY_DISABLED=1

# Non-root user — image runs as uid 10001
RUN groupadd -g 10001 app && useradd -u 10001 -g 10001 -m -s /usr/sbin/nologin app

# `standalone` output bundles only what's needed to run server.js
COPY --from=build --chown=app:app /repo/apps/web/.next/standalone ./
COPY --from=build --chown=app:app /repo/apps/web/.next/static ./apps/web/.next/static
COPY --from=build --chown=app:app /repo/apps/web/public ./apps/web/public

USER app
EXPOSE 3000

# `apps/web/server.js` is the entrypoint Next emits in standalone mode
HEALTHCHECK --interval=30s --timeout=3s --start-period=15s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:3000/').then(r=>r.ok?process.exit(0):process.exit(1)).catch(()=>process.exit(1))"

CMD ["node", "apps/web/server.js"]
