import { sql } from '../db.ts'
import { log } from '../log.ts'
import { enqueue, resetStale } from './queue.ts'
import { markFingerprintFailed } from './fingerprint.ts'
import { jobDone } from './scanState.ts'

/**
 * Scheduler tick (design/scheduled-scans.md), once a minute in every worker. Safe to run concurrently:
 * every job it creates has a deterministic dedupe key per window, and scan rows are created under an advisory lock.
 */
export async function tick() {
  const stale = await resetStale()
  if (stale.length) log.warn('reset stale jobs', { count: stale.length })
  for (const j of stale.filter((j) => j.status === 'failed')) {
    log.error('job failed', { id: j.id, kind: j.kind, final: true, error: 'worker died while running this job' })
    if (j.kind === 'fingerprint_asset') await markFingerprintFailed(j.payload.asset_id as string, 'Fingerprinting failed. Try again or re-upload.')
    if (j.kind === 'scan_asset' || j.kind === 'process_candidate') await jobDone(j.payload.scan_id as string | undefined)
  }

  // Owners due a scheduled scan: frequency daily/weekly and no scheduled scan inside the current window.
  const due = await sql<{ id: string; window: string }[]>`
    SELECT u.id, date_trunc(CASE u.scan_frequency WHEN 'weekly' THEN 'week' ELSE 'day' END, now())::text AS window
    FROM users u
    WHERE u.scan_frequency <> 'off'
      AND EXISTS (SELECT 1 FROM assets a WHERE a.owner_id = u.id AND a.fp_status = 'ready')
      AND NOT EXISTS (SELECT 1 FROM scans s WHERE s.owner_id = u.id AND s.trigger = 'schedule'
        AND s.started_at >= date_trunc(CASE u.scan_frequency WHEN 'weekly' THEN 'week' ELSE 'day' END, now()))
    LIMIT 100`
  for (const u of due) {
    await sql.begin(async (tx) => {
      await tx`SELECT pg_advisory_xact_lock(hashtext(${'sched:' + u.id}))`
      const [already] = await tx`SELECT 1 FROM scans WHERE owner_id = ${u.id} AND trigger = 'schedule' AND started_at >= ${u.window}::timestamptz`
      if (already) return
      const assets = await tx<{ id: string }[]>`SELECT id FROM assets WHERE owner_id = ${u.id} AND fp_status = 'ready'`
      const [scan] = await tx<{ id: string }[]>`
        INSERT INTO scans (owner_id, trigger, pending) VALUES (${u.id}, 'schedule', ${assets.length}) RETURNING id`
      for (const a of assets) {
        await enqueue('scan_asset', { scan_id: scan!.id, asset_id: a.id, owner_id: u.id }, { dedupeKey: `sched:${a.id}:${u.window}`, tx })
      }
    })
  }

  // Cases to re-check: sent or still live, not checked in the last 24 h.
  const cases = await sql<{ id: string; owner_id: string }[]>`
    SELECT id, owner_id FROM cases WHERE status IN ('sent', 'still_live', 'reappeared')
      AND coalesce(checked_at, sent_at) < now() - interval '24 hours' LIMIT 500`
  const day = new Date().toISOString().slice(0, 10)
  for (const c of cases) await enqueue('recheck_case', { case_id: c.id, owner_id: c.owner_id }, { dedupeKey: `rc:${c.id}:${day}` })
}
