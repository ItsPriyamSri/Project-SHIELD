# ADR-0007: Web on Vercel, API + worker + Postgres on Railway

- Status: superseded by ADR-0008 (hosted instance retired 2026-12-08)
- Date: 2026-12-07
- Replaces: the "one VPS with docker compose" deploy line in PRD §10.1 (hosted instance only; self-host is unchanged)

## Context
The hosted instance should run on Vercel. Shield has two kinds of work:
- **Web:** a static React SPA. It fits a CDN.
- **Backend:**
  - an Express API with sessions and Postgres
  - a worker that does steady CPU-bound work (ffmpeg frame sampling, SSCD inference on CPU) and claims jobs from a Postgres table in a loop

Running everything on Vercel would work, but the engine would have to bend around Vercel's function model:
- every job must finish in 300 s on Hobby, so long films need extra chunking just to fit
- container functions scale to zero after 5 idle minutes, so the ONNX model is reloaded on every cold start
- the always-on claim loop would have to become a schedule tick
- CPU-heavy inference is billed by Active CPU
- Hobby is non-commercial

Self-host (ADR-0004) still needs a plain docker compose either way.

## Decision
Split the hosted deployment.

**Vercel:** `web/`, the static Vite build only.
- `vercel.json` rewrites `/api/*` to the Railway API, plus an SPA fallback to `index.html`.
- The browser sees one origin, so session cookies stay first-party (`SameSite=Lax`) and no CORS setup is needed.

**Railway project**, one Dockerfile for both Node services:
- `api`: `node dist/api.js`. Public domain, used only as the rewrite target.
- `worker`: `node dist/worker.js`. No public domain. Always on (app sleeping off). It runs the claim loop and the scheduler tick from [scheduled-scans](../design/scheduled-scans.md), unchanged.
- `postgres`: `pgvector/pgvector:pg18` image on a Railway volume. Only reachable over the private network.
- **Railway Bucket** (S3-compatible) for original uploads.
  - The browser uploads straight to the bucket with a presigned `PUT`. The API checks ownership, type and size first, then issues the URL. Upload bytes never pass through Vercel or the API.
  - The worker downloads from the bucket to a temp file before running ffmpeg.

**Self-host:**
- the same image and the same `api`/`worker` start commands in `docker-compose.yml`
- plus Postgres, a local disk volume instead of the bucket, and an optional Caddy for TLS
- the API serves the built SPA with `express.static`, so there is one container origin and no Vercel
- the local storage driver issues signed URLs to the API's own `PUT /api/uploads/:key`, so the web client has one upload flow for both setups

## Why
- Each kind of work runs where it fits: static files on a CDN, CPU work on an always-on process with the model loaded once.
- The engine design (jobs table, claim loop, chunk sizes) is the same for hosted and self-host. There's no Vercel-specific job code.
- The cost is predictable: a fixed-size worker instead of per-CPU-second billing for inference.
- It's easy to explain: "Frontend on a CDN, backend on containers, same containers for self-hosters."

## Consequences
- Two platforms to configure: env vars on both, and deploys of web and backend are separate.
  - Web deploys on push via Vercel Git integration.
  - The backend deploys on push via Railway GitHub integration.
  - Migrations run as a Railway pre-deploy command (`node dist/migrate.js`).
- Railway Buckets aren't on the private network, so the worker reads them over the public endpoint. Bucket egress is free.
- Buckets have no automatic backups. Originals are the user's own files, so losing one means re-uploading it. Postgres gets a daily `pg_dump` to the bucket.
- The rewrite proxy adds one hop to every API call. Pin both platforms to nearby regions (Vercel `iad1`, Railway US East).
- Scan progress uses polling (PRD §10.3). If SSE is added later, check how Vercel's external-rewrite proxy handles long-lived responses first.

## Open items
- Vercel external rewrite: request body size cap and timeout for proxied API calls (uploads bypass it; check JSON API calls and any long request).
- Railway cost under real worker load (Hobby includes $5 of usage); measure in M1 with the SSCD throughput test.
- Railway Bucket billing and limits: $0.015/GB-month, free operations and egress, no backups at the time of writing.
