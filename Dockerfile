# One image for both Node services (ADR-0007). Node 22 runs the TypeScript sources directly (type stripping),
# so there is no server build step; only the web app is bundled.
#   api:     node server/src/api.ts      (SERVE_WEB=1 also serves web/dist for self-host)
#   worker:  node server/src/worker.ts
#   migrate: node server/src/migrate.ts  (Railway pre-deploy command)

FROM node:22-bookworm-slim AS build
RUN corepack enable
WORKDIR /app
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY packages/shared/package.json packages/shared/
COPY server/package.json server/
COPY web/package.json web/
RUN pnpm install --frozen-lockfile
COPY tsconfig.base.json ./
COPY packages/shared packages/shared
COPY web web
RUN pnpm --filter ./web build

FROM node:22-bookworm-slim AS prod-deps
RUN corepack enable
WORKDIR /app
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY packages/shared/package.json packages/shared/
COPY server/package.json server/
COPY web/package.json web/
RUN pnpm install --frozen-lockfile --prod

FROM node:22-bookworm-slim
RUN apt-get update && apt-get install -y --no-install-recommends ffmpeg ca-certificates && rm -rf /var/lib/apt/lists/*
WORKDIR /app
ENV NODE_ENV=production PORT=8080 STORAGE_DIR=/data/uploads MODEL_PATH=/app/models/sscd_disc_mixup.onnx
# Whole tree: pnpm only creates per-package node_modules where a package has links to make.
COPY --from=prod-deps /app ./
COPY package.json ./
COPY packages/shared/package.json packages/shared/
COPY packages/shared/src packages/shared/src
COPY server/package.json server/
COPY server/src server/src
COPY db/migrations db/migrations
COPY --from=build /app/web/dist web/dist
# The SSCD model is not in git. Export it into models/ before building, or mount it at MODEL_PATH.
COPY models/ models/
RUN mkdir -p /data/uploads && chown -R node:node /data
USER node
EXPOSE 8080
CMD ["node", "server/src/api.ts"]
