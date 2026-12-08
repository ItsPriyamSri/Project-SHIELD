import type { Scores } from '@shield/shared'
import { sql } from '../db.ts'
import { log, errInfo } from '../log.ts'
import { safeGet } from '../net/download.ts'
import { platformOf } from '../sources/index.ts'

const GONE = new Set([404, 410])

/** 'gone' | 'live' | 'unknown' (network trouble: don't change status on a guess). */
async function pageState(url: string): Promise<'gone' | 'live' | 'unknown'> {
  try {
    if (platformOf(url) === 'youtube') {
      // oEmbed answers 401/403/404 for removed or private videos without loading the watch page.
      const r = await fetch(`https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(url)}`, { signal: AbortSignal.timeout(15_000) })
      return r.ok ? 'live' : [401, 403, 404].includes(r.status) ? 'gone' : 'unknown'
    }
    const r = await safeGet(url, { maxBytes: 64 * 1024, timeoutMs: 30_000 })
    return GONE.has(r.status) ? 'gone' : r.status < 400 ? 'live' : 'unknown'
  } catch (e) {
    log.info('recheck fetch failed', { url, ...errInfo(e) })
    return 'unknown'
  }
}

/** recheck_case: page gone, or every matched media file gone, means removed; else still live. */
export async function recheckCase(p: { case_id: string; owner_id: string }) {
  const [c] = await sql<{ id: string; url: string; status: string; match_ids: string[] }[]>`
    SELECT id, url, status, match_ids FROM cases WHERE id = ${p.case_id} AND owner_id = ${p.owner_id}`
  if (!c || c.status === 'removed') return

  let state = await pageState(c.url)
  if (state === 'live') {
    const rows = await sql<{ scores: Scores }[]>`SELECT scores FROM matches WHERE id = ANY(${c.match_ids}::uuid[]) AND owner_id = ${p.owner_id}`
    const mediaUrls = [...new Set(rows.flatMap((r) => (r.scores.bestPairs ?? []).map((b) => b.mediaUrl)))].filter((u) => u !== c.url)
    if (mediaUrls.length > 0) {
      const states = await Promise.all(mediaUrls.map((u) => safeGet(u, { maxBytes: 1, range: [0, 0], timeoutMs: 20_000 })
        .then((r) => GONE.has(r.status)).catch(() => false)))
      if (states.every(Boolean)) state = 'gone'
    }
  }
  if (state === 'unknown') {
    await sql`UPDATE cases SET checked_at = now() WHERE id = ${c.id} AND owner_id = ${p.owner_id}`
    return
  }
  const status = state === 'gone' ? 'removed' : 'still_live'
  const event = { at: new Date().toISOString(), kind: status, ...(state === 'gone' ? { detail: 'Page or media no longer available' } : {}) }
  await sql.begin(async (tx) => {
    await tx`UPDATE cases SET status = ${status}, checked_at = now(), events = events || ${tx.json([event])}
             WHERE id = ${c.id} AND owner_id = ${p.owner_id}`
    if (status === 'removed') {
      await tx`UPDATE matches SET status = 'removed', updated_at = now() WHERE id = ANY(${c.match_ids}::uuid[]) AND owner_id = ${p.owner_id}`
    }
  })
}

