# One image for both Node services (ADR-0007). Node 22 runs the TypeScript sources directly (type stripping),
# so there is no server build step; only the web app is bundled.
#   api:     node server/src/api.ts      (SERVE_WEB=1 also serves web/dist for self-host)
#   worker:  node server/src/worker.ts
#   migrate: node server/src/migrate.ts  (run by the default CMD before the API starts)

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
# The SSCD model is not in git. If models/ has no exported copy, fetch the published one and check its hash.
ARG SSCD_URL=https://github.com/ItsPriyamSri/Project-SHIELD/releases/download/v2.0.0/sscd_disc_mixup.onnx
ARG SSCD_SHA256=3bef306171fe2662cad363a92be84999735630a4880a6822696f105e04bcdac9
COPY models/ models/
RUN test -f models/sscd_disc_mixup.onnx || node -e "const [u, h, o] = process.argv.slice(1); \
  fetch(u).then((r) => { if (!r.ok) throw new Error('model download failed: ' + r.status); return r.arrayBuffer() }).then((b) => { \
  const buf = Buffer.from(b), d = require('node:crypto').createHash('sha256').update(buf).digest('hex'); \
  if (d !== h) throw new Error('model checksum mismatch: ' + d); require('node:fs').writeFileSync(o, buf) })" \
  "$SSCD_URL" "$SSCD_SHA256" models/sscd_disc_mixup.onnx
RUN mkdir -p /data/uploads && chown -R node:node /data
USER node
EXPOSE 8080
# One image, two roles: SHIELD_ROLE=worker runs the worker; anything else migrates (advisory-locked) and runs the API.
CMD ["sh", "-c", "if [ \"$SHIELD_ROLE\" = worker ]; then exec node server/src/worker.ts; else node server/src/migrate.ts && exec node server/src/api.ts; fi"]
