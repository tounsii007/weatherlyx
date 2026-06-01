# Multi-stage build for the Next.js web app.
#
# (Previously used `output: 'standalone'`, but the trace-file collection phase
# OOMs BuildKit on Windows Docker Desktop. The runtime image now ships full
# node_modules + .next and starts via `next start`.)

# ---------- 1. install ----------
FROM node:26-bookworm-slim AS deps
WORKDIR /repo
# Node 25+ no longer bundles Corepack in the official images, so install it
# explicitly before enabling it (otherwise `corepack: not found`, exit 127).
RUN npm install -g corepack@latest \
 && corepack enable && corepack prepare pnpm@9.12.0 --activate

COPY pnpm-workspace.yaml package.json tsconfig.base.json ./
COPY apps/web/package.json ./apps/web/
COPY backend/package.json ./backend/
COPY packages ./packages
RUN pnpm install --no-frozen-lockfile

# ---------- 2. build ----------
FROM deps AS build
WORKDIR /repo
COPY apps/web ./apps/web
ENV SKIP_SSG=1 NEXT_TELEMETRY_DISABLED=1
RUN pnpm --filter @weatherlyx/shared build \
 && pnpm install --filter @weatherlyx/web... --no-frozen-lockfile \
 && pnpm --filter @weatherlyx/web build

# ---------- 3. runtime ----------
FROM node:26-bookworm-slim AS runtime
WORKDIR /app

ENV NODE_ENV=production
ENV PORT=3000
ENV HOSTNAME=0.0.0.0
ENV NEXT_TELEMETRY_DISABLED=1

RUN npm install -g corepack@latest \
 && corepack enable && corepack prepare pnpm@9.12.0 --activate \
 && groupadd -g 10001 app && useradd -u 10001 -g 10001 -m -s /usr/sbin/nologin app

# Copy the full repo build output (no standalone mode). We mount it into /app
# and chown to the non-root user.
COPY --from=build --chown=app:app /repo /app

USER app
EXPOSE 3000

HEALTHCHECK --interval=30s --timeout=3s --start-period=15s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:3000/').then(r=>r.ok?process.exit(0):process.exit(1)).catch(()=>process.exit(1))"

WORKDIR /app/apps/web
CMD ["node", "node_modules/next/dist/bin/next", "start", "-p", "3000", "-H", "0.0.0.0"]
