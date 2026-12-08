import { join } from 'node:path'
import { RELEASE_TAGS } from '@shield/shared'
import { config } from '../config.ts'
import { sql } from '../db.ts'
import { log, errInfo } from '../log.ts'
import { pageContext } from '../llm.ts'
import { probe } from '../media/ffmpeg.ts'
import { indexCandidate, type CandidateSample } from '../media/index.ts'
import { decide, intentScore, neighbours } from '../match/evidence.ts'
import { safeGet } from '../net/download.ts'
import { extractMedia } from '../net/extract.ts'
import { tinyFetch } from '../sources/index.ts'
import { makeTempDir } from '../storage/index.ts'
import { RetryLater } from './queue.ts'
import { bump } from './scanState.ts'
import { termsFor } from './scan.ts'

type Payload = { scan_id?: string; owner_id: string; asset_id: string; candidate_id: string; source: string }
type Media = { url: string; kind: 'image' | 'video'; from?: string }
type Cand = { id: string; url: string; page_title: string | null; page_text: string | null; media: Media[]; fp_status: string }

const IMAGE_BYTES = 15 * 1024 ** 2
const VIDEO_BYTES = 50 * 1024 ** 2
const MAX_IMAGES = 6
const MAX_VIDEOS = 2
const MEDIA_EXT = /\.(mp4|webm|mov|m4v|mkv|jpe?g|png|webp|gif|avif)$/i
const PAGE_TTL = '7 days'

/** process_candidate: fetch + fingerprint the page once (shared by all owners), then score it against one asset. */
export async function processCandidate(p: Payload) {
  const cand = await ensureFingerprinted(p.candidate_id)
  if (!cand) return
  const [asset] = await sql<{ kind: 'video' | 'image'; title: string }[]>`
    SELECT kind, title FROM assets WHERE id = ${p.asset_id} AND owner_id = ${p.owner_id}`
  if (!asset) return

  const terms = await termsFor(p.asset_id, p.owner_id)
  const text = `${cand.page_title ?? ''}\n${cand.page_text ?? ''}`
  const verdict = decide(await neighbours(cand.id, [p.asset_id]), intentScore(text, terms, RELEASE_TAGS), asset.kind)
  if (!verdict) return

  const [user] = await sql<{ llm_enabled: boolean }[]>`SELECT llm_enabled FROM users WHERE id = ${p.owner_id}`
  const [existing] = await sql<{ context: unknown }[]>`SELECT context FROM matches WHERE asset_id = ${p.asset_id} AND candidate_id = ${cand.id}`
  let context = existing?.context ?? null
  if (!context && user?.llm_enabled && verdict.evidence !== 'L1') {
    context = await pageContext(asset.title, { title: cand.page_title ?? '', text: cand.page_text ?? '' }).catch((e: unknown) => {
      log.warn('page context failed', errInfo(e))
      return null
    })
  }

  const [m] = await sql<{ id: string; inserted: boolean }[]>`
    INSERT INTO matches (owner_id, asset_id, candidate_id, scan_id, source, evidence, scores, context)
    VALUES (${p.owner_id}, ${p.asset_id}, ${cand.id}, ${p.scan_id ?? null}, ${p.source}, ${verdict.evidence},
            ${sql.json(verdict.scores as never)}, ${context === null ? null : sql.json(context as never)})
    ON CONFLICT (asset_id, candidate_id) DO UPDATE SET
      evidence = EXCLUDED.evidence, scores = EXCLUDED.scores, scan_id = EXCLUDED.scan_id,
      context = coalesce(matches.context, EXCLUDED.context), updated_at = now()
    RETURNING id, (xmax = 0) AS inserted`
  if (p.scan_id && m?.inserted) await bump(p.scan_id, p.source, 'matches')
  if (m) await markReappeared(p.owner_id, p.asset_id, cand.url, m.id)
}

/** A copy of the same asset back on a domain where a case was closed as removed. */
async function markReappeared(ownerId: string, assetId: string, url: string, matchId: string) {
  const host = new URL(url).hostname
  const rows = await sql<{ id: string; url: string }[]>`
    SELECT c.id, c.url FROM cases c
    WHERE c.owner_id = ${ownerId} AND c.status = 'removed' AND NOT (${matchId}::uuid = ANY(c.match_ids))
      AND EXISTS (SELECT 1 FROM matches m WHERE m.id = ANY(c.match_ids) AND m.asset_id = ${assetId} AND m.owner_id = ${ownerId})`
  for (const c of rows.filter((r) => new URL(r.url).hostname === host)) {
    await sql`
      UPDATE cases SET status = 'reappeared',
        events = events || ${sql.json([{ at: new Date().toISOString(), kind: 'reappeared', detail: url }])}
      WHERE id = ${c.id} AND owner_id = ${ownerId}`
  }
}

/**
 * Fetch and fingerprint a candidate unless a fresh copy exists. One job wins the claim; others wait (RetryLater).
 * A claim older than 15 minutes with no result means the worker died, so it can be taken again.
 */
async function ensureFingerprinted(id: string): Promise<Cand | null> {
  const [claimed] = await sql<Cand[]>`
    UPDATE candidates SET fp_status = 'pending', fetched_at = now()
    WHERE id = ${id} AND (
      (fp_status = 'pending' AND (fetched_at IS NULL OR fetched_at < now() - interval '15 minutes'))
      OR (fp_status <> 'pending' AND fetched_at < now() - ${PAGE_TTL}::interval))
    RETURNING id, url, page_title, page_text, media, fp_status`
  if (!claimed) {
    const [c] = await sql<Cand[]>`SELECT id, url, page_title, page_text, media, fp_status FROM candidates WHERE id = ${id}`
    if (!c) return null
    if (c.fp_status === 'pending') throw new RetryLater('candidate is being fetched by another job')
    return c
  }
  try {
    return await fingerprint(claimed)
  } catch (e) {
    await sql`UPDATE candidates SET fp_status = 'failed', fp_error = ${String((e as Error).message ?? e).slice(0, 300)} WHERE id = ${id}`
    throw e
  }
}

async function fingerprint(c: Cand): Promise<Cand> {
  let title = c.page_title ?? ''
  let text = c.page_text ?? ''
  let media: Media[] = c.media.filter((m) => m.from === 'source')

  if (MEDIA_EXT.test(new URL(c.url).pathname)) {
    media.push({ url: c.url, kind: /\.(mp4|webm|mov|m4v|mkv)$/i.test(c.url) ? 'video' : 'image' })
  } else if (media.length === 0) {
    const page = await fetchPage(c.url)
    title = page.title || title
    text = [page.description, page.text].filter(Boolean).join('\n') || text
    media = [...page.videos.slice(0, MAX_VIDEOS).map((url) => ({ url, kind: 'video' as const })),
             ...page.images.slice(0, MAX_IMAGES).map((url) => ({ url, kind: 'image' as const }))]
  }

  await sql`DELETE FROM candidate_frames WHERE candidate_id = ${c.id}`
  const tmp = await makeTempDir()
  const samples: CandidateSample[] = []
  try {
    for (const [i, m] of media.entries()) {
      const path = join(tmp.dir, String(i))
      try {
        const r = await safeGet(m.url, { dest: path, maxBytes: m.kind === 'video' ? VIDEO_BYTES : IMAGE_BYTES, timeoutMs: 60_000 })
        if (r.status >= 400 || r.bytes === 0) continue
        // ponytail: first 50 MB of a video only (no range windows / HLS segments yet); an MP4 with its index at the end fails probe and is skipped.
        const info = await probe(path)
        samples.push({ url: m.url, kind: info.kind, path })
      } catch (e) {
        log.info('candidate media skipped', { url: m.url, ...errInfo(e) })
      }
    }
    const n = await indexCandidate(c.id, samples)
    const stored = samples.map((s) => ({ url: s.url, kind: s.kind }))
    const status = n > 0 ? 'ready' : 'no_media'
    await sql`
      UPDATE candidates SET page_title = ${title.slice(0, 500)}, page_text = ${text.slice(0, 20_000)},
        media = ${sql.json(stored)}, fp_status = ${status}, fp_error = NULL, fetched_at = now()
      WHERE id = ${c.id}`
    return { ...c, page_title: title, page_text: text, media: stored, fp_status: status }
  } finally {
    await tmp.cleanup()
  }
}

/** TinyFish Fetch when configured (renders JS, handles bot walls); otherwise a plain SSRF-safe GET. HTML is parsed, never rendered. */
async function fetchPage(url: string) {
  if (config.TINYFISH_API_KEY) {
    const r = await tinyFetch(url)
    if ('error' in r) throw new Error(`page fetch failed: ${r.error}`)
    return extractMedia(r.html, url, r.links, r.images)
  }
  const r = await safeGet(url, { maxBytes: 2 * 1024 ** 2, timeoutMs: 30_000, accept: 'text/html' })
  if (r.status >= 400) throw new Error(`page fetch failed: HTTP ${r.status}`)
  return extractMedia(r.body?.toString('utf8') ?? '', r.finalUrl)
}

