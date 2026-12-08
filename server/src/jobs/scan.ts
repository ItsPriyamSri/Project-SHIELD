import { createHash } from 'node:crypto'
import { RELEASE_TAGS } from '@shield/shared'
import { sql } from '../db.ts'
import { log, errInfo } from '../log.ts'
import { frameKey } from '../media/index.ts'
import { normalizeUrl, platformOf, sources, spend, SourceError, type Hit } from '../sources/index.ts'
import { publicFrameUrl } from '../storage/index.ts'
import { enqueue } from './queue.ts'
import { addPending, bump, sourceError } from './scanState.ts'

const MAX_CANDIDATES = 60
export const urlHash = (u: string) => createHash('sha256').update(u).digest('hex')

/** Search terms for one asset: title, aliases, approved terms on the asset and on its collection. */
export async function termsFor(assetId: string, ownerId: string): Promise<string[]> {
  const [a] = await sql<{ title: string; aliases: string[]; ctitle: string | null; caliases: string[] | null; collection_id: string | null }[]>`
    SELECT a.title, a.aliases, c.title AS ctitle, c.aliases AS caliases, a.collection_id
    FROM assets a LEFT JOIN collections c ON c.id = a.collection_id AND c.owner_id = a.owner_id
    WHERE a.id = ${assetId} AND a.owner_id = ${ownerId}`
  if (!a) return []
  const rows = await sql<{ term: string }[]>`
    SELECT term FROM search_terms WHERE owner_id = ${ownerId} AND approved
      AND (asset_id = ${assetId} OR collection_id = ${a.collection_id})`
  const all = [a.title, ...a.aliases, ...(a.ctitle ? [a.ctitle, ...(a.caliases ?? [])] : []), ...rows.map((r) => r.term)]
  return [...new Map(all.map((t) => [t.trim().toLowerCase(), t.trim()])).values()].filter((t) => t.length >= 2)
}

type Allow = { kind: string; value: string }
export function allowed(url: string, list: Allow[]): boolean {
  const u = new URL(url)
  const host = u.hostname.replace(/^www\./, '')
  return list.some((a) =>
    (a.kind === 'domain' && (host === a.value || host.endsWith('.' + a.value))) ||
    (a.kind === 'url' && normalizeUrl(a.value) === normalizeUrl(url)) ||
    (a.kind === 'channel' && u.pathname.split('/').some((seg) => seg.toLowerCase().replace(/^@/, '') === a.value.toLowerCase().replace(/^@/, ''))))
}

/** scan_asset: query every enabled source, dedupe, drop allowlisted, fan out one process_candidate per URL. */
export async function scanAsset(p: { scan_id: string; asset_id: string; owner_id: string }) {
  const [user] = await sql<{ lens_enabled: boolean }[]>`SELECT lens_enabled FROM users WHERE id = ${p.owner_id}`
  const [asset] = await sql<{ id: string; kind: string }[]>`
    SELECT id, kind FROM assets WHERE id = ${p.asset_id} AND owner_id = ${p.owner_id} AND fp_status = 'ready'`
  if (!user || !asset) return

  const terms = await termsFor(asset.id, p.owner_id)
  const queries = terms.slice(0, 3).flatMap((t) => [`"${t}"`, ...RELEASE_TAGS.slice(0, 2).map((tag) => `"${t}" ${tag}`)])
  const [mid] = await sql<{ pos: number }[]>`
    SELECT pos FROM asset_frames WHERE asset_id = ${asset.id} ORDER BY pos
    OFFSET (SELECT count(*) / 2 FROM asset_frames WHERE asset_id = ${asset.id}) LIMIT 1`
  const keyframeUrl = mid ? publicFrameUrl(frameKey('a', asset.id, String(asset.kind === 'image' ? 0 : mid.pos))) : undefined
  const allow = await sql<Allow[]>`SELECT kind, value FROM allowlist WHERE owner_id = ${p.owner_id}`

  const hits = new Map<string, Hit & { norm: string }>()
  for (const src of sources) {
    if (!src.enabled(user)) continue
    if (!(await spend(p.owner_id, `source:${src.id}`, src.dailyBudget))) {
      await sourceError(p.scan_id, src.id, 'Daily budget used up; skipped until tomorrow')
      continue
    }
    try {
      const found = await src.search({ terms, queries, keyframeUrl })
      await bump(p.scan_id, src.id, 'queried')
      for (const h of found) {
        let norm: string
        try { norm = normalizeUrl(h.url) } catch { continue }
        if (!/^https?:$/.test(new URL(norm).protocol) || allowed(norm, allow)) continue
        if (!hits.has(norm)) hits.set(norm, { ...h, norm })
      }
    } catch (e) {
      log.warn('source failed', { source: src.id, scan: p.scan_id, ...errInfo(e) })
      await sourceError(p.scan_id, src.id, e instanceof SourceError ? e.message : 'Source error')
    }
  }

  for (const h of [...hits.values()].slice(0, MAX_CANDIDATES)) {
    const media = (h.media ?? []).map((m) => ({ ...m, from: 'source' }))
    const [c] = await sql<{ id: string }[]>`
      INSERT INTO candidates (url, url_hash, platform, page_title, page_text, media)
      VALUES (${h.norm}, ${urlHash(h.norm)}, ${platformOf(h.norm)}, ${h.title.slice(0, 500)}, ${h.snippet.slice(0, 2000)}, ${sql.json(media)})
      ON CONFLICT (url_hash) DO UPDATE SET
        media = CASE WHEN candidates.media = '[]'::jsonb THEN EXCLUDED.media ELSE candidates.media END
      RETURNING id`
    await bump(p.scan_id, h.source, 'candidates')
    // Count it pending before enqueueing: another worker may finish it before this loop ends.
    await addPending(p.scan_id, 1)
    const id = await enqueue('process_candidate', { scan_id: p.scan_id, owner_id: p.owner_id, asset_id: asset.id, candidate_id: c!.id, source: h.source },
      { dedupeKey: `pc:${p.scan_id}:${asset.id}:${c!.id}` })
    if (!id) await addPending(p.scan_id, -1)
  }
  await sql`UPDATE assets SET last_scan_at = now() WHERE id = ${asset.id} AND owner_id = ${p.owner_id}`
}
