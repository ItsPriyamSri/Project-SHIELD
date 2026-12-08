import { sql } from '../db.ts'

/** Add to a per-source counter in scans.counts: {source: {queried, candidates, matches}}. */
export async function bump(scanId: string, source: string, field: 'queried' | 'candidates' | 'matches', by = 1) {
  await sql`
    UPDATE scans SET counts = jsonb_set(
      CASE WHEN counts ? ${source} THEN counts ELSE counts || jsonb_build_object(${source}::text, '{}'::jsonb) END,
      ${[source, field]}::text[],
      to_jsonb(coalesce((counts #>> ${[source, field]}::text[])::int, 0) + ${by}::int))
    WHERE id = ${scanId}`
}

export async function sourceError(scanId: string, source: string, message: string) {
  await sql`UPDATE scans SET errors = errors || jsonb_build_object(${source}::text, ${message.slice(0, 300)}::text) WHERE id = ${scanId}`
}

export async function addPending(scanId: string, n: number) {
  if (n) await sql`UPDATE scans SET pending = pending + ${n} WHERE id = ${scanId}`
}

/** One scan job finished (or failed for good). The scan is done when nothing is pending. */
export async function jobDone(scanId: string | undefined) {
  if (!scanId) return
  await sql`
    UPDATE scans SET pending = greatest(pending - 1, 0),
      status = CASE WHEN pending - 1 <= 0 THEN 'done' ELSE status END,
      finished_at = CASE WHEN pending - 1 <= 0 THEN now() ELSE finished_at END
    WHERE id = ${scanId}`
}
