import { Router, type Response } from 'express'
import { z } from 'zod'
import { AddAllow, MatchFilter, UpdateMatches } from '@shield/shared'
import { sql } from '../../db.ts'
import { frameKey, mediaHash } from '../../media/index.ts'
import { normalizeUrl } from '../../sources/index.ts'
import { storage, verifyFrameSig } from '../../storage/index.ts'
import { HttpError, notFound, parse, uid } from '../core.ts'

export const reviewRouter = Router()
const Id = z.string().uuid()
const EV = { L1: 1, L2: 2, L3: 3 } as const

const MATCH_COLS = (owner: string) => sql`
  SELECT m.id, m.asset_id, m.candidate_id, m.scan_id, m.source, m.evidence, m.scores, m.context, m.status, m.created_at, m.updated_at,
    a.title AS asset_title, a.kind AS asset_kind, a.fp_hash, a.duration_s, a.collection_id, a.position, col.title AS collection_title,
    c.url, c.platform, c.page_title
  FROM matches m JOIN assets a ON a.id = m.asset_id AND a.owner_id = ${owner}
  JOIN candidates c ON c.id = m.candidate_id
  LEFT JOIN collections col ON col.id = a.collection_id AND col.owner_id = ${owner}
  WHERE m.owner_id = ${owner}`

reviewRouter.get('/matches', async (req, res) => {
  const owner = uid(req)
  const f = parse(MatchFilter, req.query)
  const minEv = f.min_evidence ? Object.entries(EV).filter(([, n]) => n >= EV[f.min_evidence!]).map(([k]) => k) : null
  res.json(await sql`${MATCH_COLS(owner)}
    ${f.status ? sql`AND m.status = ${f.status}` : sql``}
    ${f.evidence ? sql`AND m.evidence = ${f.evidence}` : sql``}
    ${minEv ? sql`AND m.evidence = ANY(${minEv})` : sql``}
    ${f.asset_id ? sql`AND m.asset_id = ${f.asset_id}` : sql``}
    ${f.collection_id ? sql`AND a.collection_id = ${f.collection_id}` : sql``}
    ${f.platform ? sql`AND c.platform = ${f.platform}` : sql``}
    ORDER BY (m.status = 'new') DESC, m.evidence DESC, m.created_at DESC LIMIT ${f.limit}`)
})

reviewRouter.get('/matches/:id', async (req, res) => {
  const owner = uid(req)
  const [m] = await sql`${MATCH_COLS(owner)} AND m.id = ${parse(Id, req.params.id)}`
  if (!m) throw notFound()
  const [c] = await sql<{ page_text: string | null; media: unknown }[]>`SELECT page_text, media FROM candidates WHERE id = ${m.candidate_id}`
  const pairs = ((m.scores as { bestPairs?: { assetPos: number; candidatePos: number; mediaUrl: string }[] }).bestPairs ?? []).map((p) => ({
    ...p,
    assetFrame: `/api/frames/a/${m.asset_id}/${m.asset_kind === 'image' ? 0 : p.assetPos}`,
    candidateFrame: `/api/frames/c/${m.candidate_id}/${mediaHash(p.mediaUrl)}_${p.candidatePos}`,
  }))
  const [cs] = await sql`SELECT id, number, status FROM cases WHERE owner_id = ${owner} AND match_ids @> ARRAY[${m.id}::uuid] LIMIT 1`
  res.json({ ...m, page_text: (c?.page_text ?? '').slice(0, 2000), media: c?.media ?? [], pairs, case: cs ?? null })
})

reviewRouter.patch('/matches', async (req, res) => {
  const b = parse(UpdateMatches, req.body)
  const rows = await sql`
    UPDATE matches SET status = ${b.status}, updated_at = now()
    WHERE id = ANY(${b.ids}::uuid[]) AND owner_id = ${uid(req)} AND status IN ('new','confirmed','dismissed')
    RETURNING id, status`
  res.json({ updated: rows.length })
})

// ---- Allowlist ----
reviewRouter.get('/allowlist', async (req, res) => {
  res.json(await sql`SELECT id, kind, value, reason FROM allowlist WHERE owner_id = ${uid(req)} ORDER BY kind, value`)
})

reviewRouter.post('/allowlist', async (req, res) => {
  const owner = uid(req)
  const b = parse(AddAllow, req.body)
  let value = b.value.toLowerCase()
  if (b.kind === 'domain') value = value.replace(/^https?:\/\//, '').split('/')[0]!.replace(/^www\./, '')
  if (b.kind === 'url') {
    try { value = normalizeUrl(b.value) } catch { throw new HttpError(400, 'value: not a valid URL') }
  }
  const [row] = await sql`
    INSERT INTO allowlist (owner_id, kind, value, reason) VALUES (${owner}, ${b.kind}, ${value}, ${b.reason ?? null})
    ON CONFLICT (owner_id, kind, value) DO UPDATE SET reason = EXCLUDED.reason RETURNING id, kind, value, reason`
  // New matches on an allowed domain/URL are dismissed right away.
  const dismissed = b.kind === 'channel' ? [] : await sql`
    UPDATE matches m SET status = 'dismissed', updated_at = now() FROM candidates c
    WHERE c.id = m.candidate_id AND m.owner_id = ${owner} AND m.status = 'new'
      AND ${b.kind === 'url' ? sql`c.url = ${value}` : sql`(substring(c.url from '^https?://([^/:]+)') = ${value} OR substring(c.url from '^https?://([^/:]+)') LIKE ${'%.' + value})`}
    RETURNING m.id`
  res.status(201).json({ ...row, dismissed: dismissed.length })
})

reviewRouter.delete('/allowlist/:id', async (req, res) => {
  const r = await sql`DELETE FROM allowlist WHERE id = ${parse(Id, req.params.id)} AND owner_id = ${uid(req)}`
  if (!r.count) throw notFound()
  res.status(204).end()
})

// ---- Frame thumbnails ----
const Name = z.string().regex(/^[\w-]{1,80}$/)

async function sendFrame(res: Response, key: string, cache: string) {
  const body = await storage.get(key)
  if (!body) throw notFound()
  res.setHeader('content-type', 'image/jpeg')
  res.setHeader('cache-control', cache)
  res.setHeader('x-content-type-options', 'nosniff')
  body.pipe(res)
}

reviewRouter.get('/frames/a/:asset/:name', async (req, res) => {
  const id = parse(Id, req.params.asset)
  const [a] = await sql`SELECT 1 FROM assets WHERE id = ${id} AND owner_id = ${uid(req)}`
  if (!a) throw notFound()
  await sendFrame(res, frameKey('a', id, parse(Name, req.params.name)), 'private, max-age=86400')
})

/** Candidate frames are shared data, but only shown to owners who have a match on that candidate. */
reviewRouter.get('/frames/c/:cand/:name', async (req, res) => {
  const id = parse(Id, req.params.cand)
  const [m] = await sql`SELECT 1 FROM matches WHERE candidate_id = ${id} AND owner_id = ${uid(req)} LIMIT 1`
  if (!m) throw notFound()
  await sendFrame(res, frameKey('c', id, parse(Name, req.params.name)), 'private, max-age=86400')
})

export const publicFramesRouter = Router()
/** Signed, expiring keyframe URL for the opt-in Lens source. No session: the HMAC is the authorisation. */
publicFramesRouter.get('/frames/public/f/a/:asset/:file', async (req, res) => {
  const name = parse(z.string().regex(/^[\w-]{1,80}\.jpg$/), req.params.file)
  const key = `f/a/${parse(Id, req.params.asset)}/${name}`
  const q = parse(z.object({ exp: z.coerce.number(), sig: z.string() }), req.query)
  if (!verifyFrameSig(key, q.exp, q.sig)) throw notFound()
  await sendFrame(res, key, 'public, max-age=600')
})
