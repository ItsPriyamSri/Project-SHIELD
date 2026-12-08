import { Router } from 'express'
import { z } from 'zod'
import { DraftNotice, MarkSent, type Scores } from '@shield/shared'
import { sql } from '../../db.ts'
import { enqueue } from '../../jobs/queue.ts'
import { routesFor } from '../../notice/routes.ts'
import { dmcaNotice } from '../../notice/template.ts'
import { HttpError, notFound, parse, uid } from '../core.ts'

export const casesRouter = Router()
const Id = z.string().uuid()

type Row = { id: string; url: string; platform: string; asset_title: string; evidence: string; scores: Scores; status: string }

async function ownedMatches(owner: string, ids: string[]) {
  const rows = await sql<Row[]>`
    SELECT m.id, c.url, c.platform, a.title AS asset_title, m.evidence, m.scores, m.status
    FROM matches m JOIN candidates c ON c.id = m.candidate_id JOIN assets a ON a.id = m.asset_id AND a.owner_id = ${owner}
    WHERE m.id = ANY(${ids}::uuid[]) AND m.owner_id = ${owner}`
  if (rows.length !== new Set(ids).size) throw notFound()
  return rows
}

/**
 * Group key for one notice: a YouTube channel / Telegram channel / website host.
 * A course creator with ten lessons on one Telegram channel gets one notice and one case (DESIGN §6.2).
 */
export function groupKey(url: string): string {
  const u = new URL(url)
  if (u.hostname === 't.me') return `t.me/${u.pathname.split('/').filter((s) => s !== 's')[1] ?? ''}`
  return u.hostname
}

/** Draft notices: one per group, with routes. Nothing is stored or sent. */
casesRouter.post('/notices/draft', async (req, res) => {
  const b = parse(DraftNotice, req.body)
  const rows = await ownedMatches(uid(req), b.match_ids)
  if (rows.some((r) => !['new', 'confirmed'].includes(r.status))) throw new HttpError(409, 'Some matches were already actioned or dismissed')
  const groups = new Map<string, Row[]>()
  for (const r of rows) groups.set(groupKey(r.url), [...(groups.get(groupKey(r.url)) ?? []), r])
  const drafts = []
  for (const [group, items] of groups) {
    drafts.push({
      group,
      match_ids: items.map((i) => i.id),
      urls: items.map((i) => i.url),
      routes: await routesFor(items[0]!.url),
      notice_text: dmcaNotice(items.map((i) => ({ url: i.url, assetTitle: i.asset_title, evidence: i.evidence, scores: i.scores }))),
    })
  }
  res.json(drafts)
})

/**
 * The human sent the notice outside Shield. Records a case. The stored text keeps identity placeholders:
 * the client sends the template, not the filled-in copy (enforced loosely: filled identity is refused).
 */
casesRouter.post('/cases', async (req, res) => {
  const owner = uid(req)
  const b = parse(MarkSent, req.body)
  if (!b.notice_text.includes('{{NAME}}')) throw new HttpError(400, 'Send the notice template with identity placeholders; your details stay in your browser')
  const rows = await ownedMatches(owner, b.match_ids)
  if (rows.some((r) => !['new', 'confirmed'].includes(r.status))) throw new HttpError(409, 'Some matches were already actioned or dismissed')
  if (new Set(rows.map((r) => groupKey(r.url))).size > 1) throw new HttpError(400, 'One case covers one site or channel')
  const route = (await routesFor(rows[0]!.url)).find((r) => r.id === b.route_id)
  if (!route) throw new HttpError(400, 'Unknown route for this site')
  const now = new Date().toISOString()
  const c = await sql.begin(async (tx) => {
    // Per-account numbering; the lock serialises concurrent inserts for one owner.
    await tx`SELECT pg_advisory_xact_lock(hashtext(${'case-number:' + owner}))`
    const [c] = await tx<{ id: string; number: number }[]>`
      INSERT INTO cases (owner_id, number, match_ids, url, route, notice_text, events)
      VALUES (${owner}, (SELECT coalesce(max(number), 0) + 1 FROM cases WHERE owner_id = ${owner}), ${b.match_ids}, ${rows[0]!.url}, ${tx.json(route)}, ${b.notice_text},
              ${tx.json([{ at: now, kind: 'sent', detail: route.label }])})
      RETURNING id, number`
    // Re-check status under the row update so a double submit can't create two cases (rolls back the insert).
    const moved = await tx`UPDATE matches SET status = 'actioned', updated_at = now()
      WHERE id = ANY(${b.match_ids}::uuid[]) AND owner_id = ${owner} AND status IN ('new', 'confirmed')`
    if (moved.count !== new Set(b.match_ids).size) throw new HttpError(409, 'Some matches were already actioned or dismissed')
    await tx`INSERT INTO audit_log (owner_id, action, detail) VALUES (${owner}, 'notice_marked_sent',
      ${tx.json({ case_id: c!.id, match_ids: b.match_ids, route: route.id, attest_good_faith: true, attest_perjury: true })})`
    return c!
  })
  res.status(201).json(c)
})

casesRouter.get('/cases', async (req, res) => {
  res.json(await sql`
    SELECT id, number, url, route, status, sent_at, checked_at, cardinality(match_ids) AS match_count
    FROM cases WHERE owner_id = ${uid(req)} ORDER BY sent_at DESC LIMIT 500`)
})

casesRouter.get('/cases/:id', async (req, res) => {
  const owner = uid(req)
  const [c] = await sql`SELECT * FROM cases WHERE id = ${parse(Id, req.params.id)} AND owner_id = ${owner}`
  if (!c) throw notFound()
  const matches = await sql`
    SELECT m.id, m.evidence, m.status, a.title AS asset_title, cd.url FROM matches m
    JOIN assets a ON a.id = m.asset_id AND a.owner_id = ${owner} JOIN candidates cd ON cd.id = m.candidate_id
    WHERE m.id = ANY(${c.match_ids}::uuid[]) AND m.owner_id = ${owner}`
  res.json({ ...c, matches })
})

casesRouter.post('/cases/:id/recheck', async (req, res) => {
  const owner = uid(req)
  const [c] = await sql<{ id: string }[]>`SELECT id FROM cases WHERE id = ${parse(Id, req.params.id)} AND owner_id = ${owner}`
  if (!c) throw notFound()
  await enqueue('recheck_case', { case_id: c.id, owner_id: owner }, { dedupeKey: `rc:${c.id}:manual:${Math.floor(Date.now() / 600_000)}` })
  res.status(202).json({ ok: true })
})
