# --- build stage ---
FROM node:20-bookworm-slim AS build
WORKDIR /repo

RUN corepack enable && corepack prepare pnpm@9.12.0 --activate

# Copy lockfile + workspace manifests first for layer caching
COPY pnpm-workspace.yaml package.json tsconfig.base.json ./
COPY backend/package.json backend/tsconfig.json backend/nest-cli.json ./backend/
COPY packages ./packages
RUN pnpm install --frozen-lockfile

# Copy sources and build
COPY backend ./backend
RUN pnpm --filter @weatherlyx/backend build

# Prune dev deps for runtime
RUN pnpm --filter @weatherlyx/backend deploy --prod /pruned

# --- runtime stage ---
FROM node:20-bookworm-slim AS runtime
WORKDIR /app
ENV NODE_ENV=production
ENV NODE_OPTIONS=--enable-source-maps

RUN groupadd -g 10001 app && useradd -u 10001 -g 10001 -m -s /usr/sbin/nologin app
COPY --from=build --chown=app:app /pruned ./

USER app
EXPOSE 4000
HEALTHCHECK --interval=30s --timeout=3s --start-period=10s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:4000/v1/health').then(r=>r.ok?process.exit(0):process.exit(1))"
CMD ["node", "dist/main.js"]
