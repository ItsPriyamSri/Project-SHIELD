import { dmcaNotice } from '@shield/shared'
import { ApiError, type CaseDetail, type Draft, type Match } from '../api'
import snapshot from './snapshot.json'

/**
 * Static demo backend (ADR-0008). Answers from a snapshot recorded from a real local run.
 * Changes live in this tab's memory only; nothing is stored or sent anywhere.
 */
type Snapshot = { get: Record<string, unknown>; drafts: Record<string, Pick<Draft, 'group' | 'routes'>> }
const snap = structuredClone(snapshot) as unknown as Snapshot
const get = snap.get
const DEMO_ONLY = 'This is a demo with sample data. Run Shield yourself to do this.'

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null

/** Every recorded object with this id (the same match appears in lists, detail and cases). */
function each(ids: Set<string>, fn: (o: Record<string, unknown>) => void, v: unknown = get) {
  if (Array.isArray(v)) v.forEach((x) => each(ids, fn, x))
  else if (isObj(v)) {
    if (typeof v.id === 'string' && ids.has(v.id) && 'evidence' in v) fn(v)
    Object.values(v).forEach((x) => each(ids, fn, x))
  }
}

const matchById = (id: string) => (get['/matches'] as Match[]).find((m) => m.id === id)

export async function demoApi<T>(path: string, init: { method?: string; json?: unknown }): Promise<T> {
  await new Promise((r) => setTimeout(r, 120))
  const method = (init.method ?? 'GET').toUpperCase()
  const body = (init.json ?? {}) as Record<string, unknown>
  const done = <R>(v: R) => structuredClone(v) as unknown as T

  if (method === 'GET') {
    const hit = get[path] ?? get[path.split('?')[0]!]
    if (hit !== undefined) return done(filtered(path, hit))
    throw new ApiError(404, 'Not in the demo data')
  }
  if (method === 'PATCH' && path === '/me') return done(Object.assign(get['/me'] as object, body))
  if (method === 'PATCH' && path === '/matches') {
    const ids = new Set(body.ids as string[])
    const touched = new Set<string>()
    each(ids, (o) => { if (o.status !== 'actioned') { o.status = body.status; touched.add(o.id as string) } })
    return done({ updated: touched.size })
  }
  if (method === 'POST' && path === '/notices/draft') {
    const groups = new Map<string, Match[]>()
    for (const id of body.match_ids as string[]) {
      const m = matchById(id)
      const g = snap.drafts[id]
      if (!m || !g) throw new ApiError(404, 'Not in the demo data')
      groups.set(g.group, [...(groups.get(g.group) ?? []), m])
    }
    return done([...groups].map(([group, ms]) => ({
      group, match_ids: ms.map((m) => m.id), urls: ms.map((m) => m.url), routes: snap.drafts[ms[0]!.id]!.routes,
      notice_text: dmcaNotice(ms.map((m) => ({ url: m.url, assetTitle: m.asset_title, evidence: m.evidence, scores: m.scores }))),
    } satisfies Draft)))
  }
  if (method === 'POST' && path === '/cases') return done(markSent(body))
  if (method === 'POST' && path === '/auth/signout') return done({ ok: true })
  throw new ApiError(409, DEMO_ONLY)
}

/** GET /matches?… filters the recorded list the way the server would, so confirm/dismiss moves rows between tabs. */
function filtered(path: string, hit: unknown) {
  if (!path.startsWith('/matches?') || !Array.isArray(hit)) return hit
  const q = new URLSearchParams(path.split('?')[1])
  const all = get['/matches'] as Match[]
  const is = (k: string, v: unknown) => !q.get(k) || q.get(k) === v
  // Same filters and order as GET /api/matches (L1 < L2 < L3 compares as strings).
  return all
    .filter((m) => is('status', m.status) && is('evidence', m.evidence) && is('asset_id', m.asset_id) && is('collection_id', m.collection_id) && is('platform', m.platform)
      && (!q.get('min_evidence') || m.evidence >= q.get('min_evidence')!))
    .sort((x, y) => Number(y.status === 'new') - Number(x.status === 'new') || y.evidence.localeCompare(x.evidence) || y.created_at.localeCompare(x.created_at))
}

function markSent(body: Record<string, unknown>) {
  const ids = body.match_ids as string[]
  const ms = ids.map(matchById).filter((m): m is Match => Boolean(m))
  const route = snap.drafts[ids[0]!]!.routes.find((r) => r.id === body.route_id)!
  const cases = (get['/cases'] ?? (get['/cases'] = [])) as CaseDetail[]
  const number = Math.max(0, ...cases.map((c) => c.number)) + 1
  const id = `demo-case-${number}`
  const now = new Date().toISOString()
  const c: CaseDetail = {
    id, number, url: ms[0]!.url, route, status: 'sent', sent_at: now, checked_at: null, match_count: ms.length,
    notice_text: body.notice_text as string, events: [{ at: now, kind: 'sent', detail: route.label }],
    matches: ms.map((m) => ({ id: m.id, evidence: m.evidence, status: 'actioned', asset_title: m.asset_title, url: m.url })),
  }
  each(new Set(ids), (o) => { o.status = 'actioned' })
  cases.unshift(c)
  get[`/cases/${id}`] = c
  return { id, number }
}
