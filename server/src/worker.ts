import { setTimeout as sleep } from 'node:timers/promises'
import { sql } from './db.ts'
import { log, errInfo, exitOnCrash, redact } from './log.ts'
import { claim, complete, fail, retryLater, RetryLater, type Job } from './jobs/queue.ts'
import { fingerprintAsset, FingerprintRejected, markFingerprintFailed } from './jobs/fingerprint.ts'
import { suggestTerms } from './jobs/suggest.ts'
import { scanAsset } from './jobs/scan.ts'
import { processCandidate } from './jobs/candidate.ts'
import { recheckCase } from './jobs/recheck.ts'
import { jobDone } from './jobs/scanState.ts'
import { tick } from './jobs/scheduler.ts'

/* eslint-disable @typescript-eslint/no-explicit-any */
const handlers: Record<Job['kind'], (p: any) => Promise<unknown>> = {
  fingerprint_asset: fingerprintAsset,
  suggest_terms: suggestTerms,
  scan_asset: scanAsset,
  process_candidate: processCandidate,
  recheck_case: recheckCase,
}
const countsTowardScan = (j: Job) => j.kind === 'scan_asset' || j.kind === 'process_candidate'

/** Run one claimed job. Returns false when the queue was empty. */
export async function runOne(): Promise<boolean> {
  const job = await claim()
  if (!job) return false
  const started = Date.now()
  try {
    await handlers[job.kind](job.payload)
    await complete(job.id)
    if (countsTowardScan(job)) await jobDone(job.payload.scan_id as string | undefined)
    log.info('job done', { id: job.id, kind: job.kind, ms: Date.now() - started })
  } catch (e) {
    if (e instanceof RetryLater) {
      await retryLater(job, e.seconds)
      return true
    }
    const permanent = e instanceof FingerprintRejected
    const final = permanent ? (await fail({ ...job, attempts: 99 }, redact(String(e))), true) : await fail(job, redact(String(e)))
    log[final ? 'error' : 'warn']('job failed', { id: job.id, kind: job.kind, attempt: job.attempts, final, ...errInfo(e) })
    if (final && job.kind === 'fingerprint_asset') await markFingerprintFailed(job.payload.asset_id as string, permanent ? (e as Error).message : 'Fingerprinting failed. Try again or re-upload.')
    if (final && countsTowardScan(job)) await jobDone(job.payload.scan_id as string | undefined)
  }
  return true
}

/** Tests: run jobs until the queue has nothing due. */
export async function drain(max = 1000) {
  for (let i = 0; i < max; i++) if (!(await runOne())) return i
  throw new Error('drain: queue did not empty')
}

export function startWorker(concurrency = Number(process.env.WORKER_CONCURRENCY ?? 2)) {
  let stopping = false
  const loop = async () => {
    while (!stopping) {
      const worked = await runOne().catch((e: unknown) => { log.error('worker loop error', errInfo(e)); return false })
      if (!worked) await sleep(1000)
    }
  }
  const loops = Array.from({ length: concurrency }, loop)
  const runTick = () => tick().catch((e: unknown) => log.error('scheduler tick failed', errInfo(e)))
  void runTick()
  const timer = setInterval(runTick, 60_000)
  log.info('worker started', { concurrency })
  return async () => {
    stopping = true
    clearInterval(timer)
    await Promise.all(loops)
  }
}

if (import.meta.main) {
  exitOnCrash()
  const stop = startWorker()
  for (const sig of ['SIGTERM', 'SIGINT'] as const) {
    process.once(sig, async () => {
      log.info('worker stopping', { sig })
      // ponytail: jobs still running after 25 s are left to the lease reset (15 min), not released eagerly.
      const timedOut = await Promise.race([stop().then(() => false), sleep(25_000).then(() => true)])
      if (timedOut) log.warn('worker stop timed out; in-flight jobs will be retried after their lease')
      await sql.end({ timeout: 5 })
      process.exit(0)
    })
  }
}
