# Scheduled scans and removal re-checks (M6): design

Status: implemented (Node worker + Postgres jobs table). Replaces the v1 Cloud Functions/FCM design.

## Objective
Scan assets and re-check sent takedowns on a schedule without the user's tab open, and show the owner what changed next time they open Shield (email digest is P2).

## Components
- **Jobs table** (`jobs`, see PRD §10.4). Workers claim with
  `UPDATE jobs SET status='running', locked_by=$1, locked_at=now() WHERE id = (SELECT id FROM jobs WHERE status='queued' AND run_at <= now() ORDER BY run_at FOR UPDATE SKIP LOCKED LIMIT 1) RETURNING *`.
  A job stuck in `running` past a lease timeout (e.g. 15 min) is reset to `queued` by the scheduler tick.
- **Scheduler tick** (inside the worker process, every minute): for each asset whose owner's scan frequency is daily/weekly and whose last scan window has passed, insert one `scan_asset` job; for each case in `sent` / `still_live` whose `checked_at` is older than 24 h, insert one `recheck_case` job.
- **`scan_asset` job:** the same code path as "Scan now" (PRD §10.3), with the owner's daily source budget.
- **`recheck_case` job:** fetch the case URL through the SSRF-safe downloader; 404/410 or media no longer matching → `removed`; otherwise `still_live`. A new match for the same asset on the same domain after `removed` → `reappeared`, linked to the case.
- **"Scan now" API** (`POST /api/scans`): requires a session; asset ids are filtered by `owner_id = session user` (ownership, not just login); enqueues the same jobs with `trigger='manual'`.

## Idempotency
Scheduled jobs get a deterministic key `(kind, asset_id | case_id, window_start)` with a unique index, inserted with `ON CONFLICT DO NOTHING`, so two scheduler ticks or two workers never double-scan a window. Matches are unique on `(asset_id, candidate_id)`.

## Retries and failure handling
- Failed job: `attempts += 1`, `run_at = now() + backoff(attempts)` (1 min, 5 min, 30 min), `failed` after 3 attempts with `last_error` stored.
- A source adapter error is recorded in `scans.errors` and does not fail the scan. A total outage leaves previous results untouched; the UI shows "Last scan failed" with the reason.
- No error is swallowed without a structured log line (no secrets, no notice PII).

## Budgets
Per-owner daily budgets per source (YouTube quota units, SerpApi searches, TinyFish requests) are checked before each call; a scan that hits a budget stops that source and records `budgetExceeded`. Global budgets cap the whole instance on hosted deployments.

## Data model changes
None beyond PRD §10.4: `scans.trigger`, `cases.checked_at`, unique `jobs` dedupe key. Users get `scan_frequency (off|daily|weekly)`.

## Tests
- Claim query: two concurrent workers never get the same job (integration test against real Postgres).
- Dedupe key: double scheduler tick inserts one job.
- Ownership: user B cannot enqueue a scan for user A's asset (API test).
- Re-check classifier: 404, 410, 200 with different media, 200 with same media.
