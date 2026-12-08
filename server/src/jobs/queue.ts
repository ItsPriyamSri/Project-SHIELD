import { hostname } from 'node:os'
import type { TransactionSql } from 'postgres'
import { sql } from '../db.ts'

export type JobKind = 'fingerprint_asset' | 'suggest_terms' | 'scan_asset' | 'process_candidate' | 'recheck_case'
export type Job = { id: string; kind: JobKind; payload: Record<string, unknown>; attempts: number }

export const WORKER_ID = `${hostname()}:${process.pid}`
const LEASE = '15 minutes'
const BACKOFF_S = [60, 300, 1800] // 1 min, 5 min, 30 min; failed after 3 attempts

/** Enqueue a job. With a dedupe key, a second enqueue of the same key is a no-op (ON CONFLICT DO NOTHING). */
export async function enqueue(kind: JobKind, payload: object, opts: { dedupeKey?: string; runAt?: Date; tx?: typeof sql | TransactionSql } = {}) {
  const db = opts.tx ?? sql
  const [row] = await db<{ id: string }[]>`
    INSERT INTO jobs (kind, payload, dedupe_key, run_at)
    VALUES (${kind}, ${sql.json(payload as never)}, ${opts.dedupeKey ?? null}, ${opts.runAt ?? new Date()})
    ON CONFLICT (dedupe_key) DO NOTHING RETURNING id`
  return row?.id ?? null
}

/** Claim one due job. SKIP LOCKED means concurrent workers never get the same row. */
export async function claim(): Promise<Job | null> {
  const [job] = await sql<Job[]>`
    UPDATE jobs SET status = 'running', locked_by = ${WORKER_ID}, locked_at = now(), attempts = attempts + 1
    WHERE id = (
      SELECT id FROM jobs WHERE status = 'queued' AND run_at <= now()
      ORDER BY run_at FOR UPDATE SKIP LOCKED LIMIT 1
    )
    RETURNING id, kind, payload, attempts`
  return job ?? null
}

export async function complete(id: string) {
  await sql`UPDATE jobs SET status = 'done', locked_by = NULL WHERE id = ${id}`
}

/** Retry with backoff, or mark failed after the last attempt. Returns true when the job is permanently failed. */
export async function fail(job: Job, error: string): Promise<boolean> {
  const final = job.attempts >= BACKOFF_S.length
  const delay = BACKOFF_S[Math.min(job.attempts - 1, BACKOFF_S.length - 1)]!
  await sql`
    UPDATE jobs SET status = ${final ? 'failed' : 'queued'}, locked_by = NULL, last_error = ${error.slice(0, 2000)},
      run_at = now() + ${delay + ' seconds'}::interval
    WHERE id = ${job.id}`
  return final
}

/**
 * Jobs stuck in running past the lease (worker crashed) go back to the queue, unless they are out of
 * attempts: a job that crashes the process every time (OOM in ffmpeg/onnx) must not loop forever.
 * Returns the jobs failed this way so the caller can finish their bookkeeping.
 */
export async function resetStale() {
  return sql<(Job & { status: string })[]>`
    UPDATE jobs SET status = CASE WHEN attempts >= ${BACKOFF_S.length} THEN 'failed' ELSE 'queued' END, locked_by = NULL,
      last_error = CASE WHEN attempts >= ${BACKOFF_S.length} THEN 'worker died while running this job' ELSE last_error END
    WHERE status = 'running' AND locked_at < now() - ${LEASE}::interval
    RETURNING id, kind, payload, attempts, status`
}

/** Thrown by a job that must wait for something else (e.g. another job fetching the same page). Not an attempt. */
export class RetryLater extends Error {
  seconds: number
  constructor(message: string, seconds = 30) { super(message); this.seconds = seconds }
}

export async function retryLater(job: Job, seconds: number) {
  await sql`UPDATE jobs SET status = 'queued', locked_by = NULL, attempts = attempts - 1, run_at = now() + ${seconds + ' seconds'}::interval WHERE id = ${job.id}`
}
