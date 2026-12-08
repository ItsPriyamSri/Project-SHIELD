/**
 * Records the static demo (ADR-0008) from a running local Shield instance:
 * every GET the UI makes, one draft per open match, and the frame stills they point at.
 *
 *   SHIELD_URL=http://localhost:8080 OWNER_PASSWORD=… pnpm demo:capture
 *   (or DEV_EMAIL=you@example.com against a dev instance with AUTH_DEV_LOGIN=1)
 *
 * Writes web/src/demo/snapshot.json and web/public/demo/frames/. Review both before committing.
 */
import { mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'

const BASE = process.env.SHIELD_URL ?? 'http://localhost:8080'
const ORIGIN = process.env.SHIELD_ORIGIN ?? 'http://localhost:5173'
const web = join(import.meta.dirname, '../web')
const framesDir = join(web, 'public/demo/frames')
let cookie = ''

async function call(method: string, path: string, json?: unknown) {
  const res = await fetch(`${BASE}/api${path}`, {
    method,
    headers: { cookie, origin: ORIGIN, ...(json !== undefined ? { 'content-type': 'application/json' } : {}) },
    body: json !== undefined ? JSON.stringify(json) : undefined,
  })
  const set = res.headers.get('set-cookie')
  if (set) cookie = set.split(';')[0]!
  if (!res.ok) throw new Error(`${method} ${path}: ${res.status} ${await res.text()}`)
  return res
}
const getJson = async <T>(path: string) => (await (await call('GET', path)).json()) as T

// Sign in.
if (process.env.OWNER_PASSWORD) await call('POST', '/auth/password', { password: process.env.OWNER_PASSWORD })
else if (process.env.DEV_EMAIL) await call('POST', '/auth/dev', { email: process.env.DEV_EMAIL })
else throw new Error('Set OWNER_PASSWORD or DEV_EMAIL')

type Row = { id: string; status?: string; collection_id?: string | null }
const get: Record<string, unknown> = {}
const record = async <T>(path: string) => (get[path] = await getJson<T>(path)) as T

const me = await record<Record<string, unknown>>('/me')
Object.assign(me, { email: 'demo@example.com', name: 'Demo' })
const assets = await record<Row[]>('/assets')
const collections = await record<Row[]>('/collections')
const matches = await record<Row[]>('/matches?limit=500')
get['/matches'] = matches
delete get['/matches?limit=500']
await record('/scans')
const cases = await record<Row[]>('/cases')
await record('/allowlist')

for (const a of assets) {
  await record(`/assets/${a.id}`)
  await record(`/terms?asset_id=${a.id}`)
}
for (const c of collections) {
  await record(`/assets?collection_id=${c.id}`)
  await record(`/terms?collection_id=${c.id}`)
}
for (const m of matches) await record(`/matches/${m.id}`)
for (const c of cases) await record(`/cases/${c.id}`)

// One draft per open match gives its site group and takedown routes; the demo builds notices from these.
const drafts: Record<string, { group: string; routes: unknown }> = {}
for (const m of matches.filter((x) => x.status === 'new' || x.status === 'confirmed')) {
  const [d] = (await (await call('POST', '/notices/draft', { match_ids: [m.id] })).json()) as { group: string; routes: unknown }[]
  drafts[m.id] = { group: d!.group, routes: d!.routes }
}

// Frame stills referenced anywhere in the snapshot.
const text = JSON.stringify({ get, drafts })
if (/sig=|token=|Bearer /i.test(text)) throw new Error('Snapshot contains something that looks like a credential; not writing it')
const frames = [...new Set(text.match(/\/api\/frames\/[ac]\/[\w-]+\/[\w.-]+/g) ?? [])]
rmSync(framesDir, { recursive: true, force: true })
for (const f of frames) {
  const out = join(framesDir, `${f.slice('/api/frames/'.length)}.jpg`)
  mkdirSync(dirname(out), { recursive: true })
  const res = await fetch(`${BASE}${f}`, { headers: { cookie } })
  if (!res.ok) { console.warn(`skipped ${f}: ${res.status}`); continue }
  writeFileSync(out, Buffer.from(await res.arrayBuffer()))
}

writeFileSync(join(web, 'src/demo/snapshot.json'), JSON.stringify({ get, drafts }, null, 1) + '\n')
console.log(JSON.stringify({ responses: Object.keys(get).length, drafts: Object.keys(drafts).length, frames: frames.length }))
