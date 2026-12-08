# ADR-0002: PostgreSQL + pgvector for data, vectors and jobs

- Status: accepted
- Date: 2026-12-01

## Context
Shield stores relational data (user → asset → match → case; one public candidate shared by many users' assets), frame vectors (512-d per sampled frame) and background jobs. MongoDB (the "M" in MERN) was considered; its self-hosted vector search reached GA in 2026 but needs MongoDB 8.2+ plus a separate `mongot` process (SSPL).

## Decision
One PostgreSQL database with the pgvector extension:
- relational tables with foreign keys and unique constraints (e.g. one match per `(asset_id, candidate_id)`);
- `vector(512)` columns with HNSW cosine indexes for frame similarity;
- a `jobs` table claimed with `SELECT … FOR UPDATE SKIP LOCKED` instead of Redis/BullMQ/Celery.

## Why
- The data is relational; constraints enforce invariants the app would otherwise re-check in code.
- Vector search, app data and the queue live in one process with one backup — fewer moving parts to deploy and explain.
- A Postgres queue is transactional: a scan row and its jobs commit together. Throughput needs are tiny (well under 100 jobs/s).

## Consequences
- Must tune HNSW (`m`, `ef_search`) for recall at expected frame counts; measure in M1/M3.
- If job volume ever outgrows Postgres, swap the queue behind the same `enqueue/claim` functions.
