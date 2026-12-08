import { execFileSync } from 'node:child_process'
import { createServer, type Server } from 'node:http'
import { mkdtempSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import request from 'supertest'
import { createApp } from '../src/http/app.ts'
import { sql } from '../src/db.ts'
import { drain } from '../src/worker.ts'

const ORIGIN = 'http://localhost:5173'
const app = createApp()
const dir = mkdtempSync(join(tmpdir(), 'shield-api-'))
const ff = (...args: string[]) => execFileSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', ...args])

// Original: 40 s synthetic clip. Pirate copy: the same clip cropped and re-encoded, linked from a fixture page.
const original = join(dir, 'original.mp4')
const pirate = join(dir, 'pirate.mp4')
let fixture: Server

async function signIn(email: string) {
  const agent = request.agent(app)
  await agent.post('/api/auth/dev').set('origin', ORIGIN).send({ email }).expect(200)
  return agent
}

async function upload(agent: ReturnType<typeof request.agent>, path: string, title: string) {
  const body = readFileSync(path)
  const up = await agent.post('/api/uploads').set('origin', ORIGIN).send({ filename: 'x.mp4', mime: 'video/mp4', size: body.length }).expect(200)
  await agent.put(up.body.url).set('origin', ORIGIN).set('content-type', 'video/mp4').send(body).expect(200)
  const a = await agent.post('/api/assets').set('origin', ORIGIN)
    .send({ title, kind: 'video', upload_key: up.body.key, ownership_attested: true }).expect(201)
  return a.body.id as string
}

beforeAll(async () => {
  ff('-f', 'lavfi', '-i', 'mandelbrot=s=480x270:r=25', '-f', 'lavfi', '-i', 'testsrc2=s=480x270:r=25', '-filter_complex', '[0][1]blend=all_mode=addition,hue=H=t/4', '-t', '40', '-pix_fmt', 'yuv420p', original)
  ff('-i', original, '-vf', 'crop=iw*0.85:ih*0.85,scale=640:-2', '-b:v', '400k', '-pix_fmt', 'yuv420p', pirate)
  fixture = createServer((req, res) => {
    const base = `http://127.0.0.1:${(fixture.address() as { port: number }).port}`
    if (req.url?.startsWith('/search')) {
      res.setHeader('content-type', 'application/json')
      return res.end(JSON.stringify({ hits: [{ url: `${base}/watch.html`, title: 'Night Orbit 2026 HDRip free download', snippet: 'full movie' }] }))
    }
    if (req.url === '/watch.html') return res.end(`<html><head><title>Night Orbit HDRip</title></head><body><video src="/clip.mp4"></video></body></html>`)
    if (req.url === '/clip.mp4') { res.setHeader('content-type', 'video/mp4'); return res.end(readFileSync(pirate)) }
    res.statusCode = 404
    res.end()
  }).listen(0, '127.0.0.1')
  await new Promise((r) => fixture.once('listening', r))
  process.env.FIXTURE_BASE_URL = `http://127.0.0.1:${(fixture.address() as { port: number }).port}`
})

afterAll(async () => {
  fixture?.close()
  await sql.end({ timeout: 5 })
})

describe('auth and csrf', () => {
  it('rejects anonymous and cross-site requests', async () => {
    await request(app).get('/api/me').expect(401)
    const a = await signIn('csrf@example.com')
    await a.patch('/api/me').set('origin', 'https://evil.example').send({ density: 'compact' }).expect(403)
    await a.patch('/api/me').send({ density: 'compact' }).expect(403)
    const me = await a.patch('/api/me').set('origin', ORIGIN).send({ density: 'compact', workspace_mode: 'catalog' }).expect(200)
    expect(me.body).toMatchObject({ density: 'compact', workspace_mode: 'catalog' })
  })
})

describe('scan pipeline end to end, then ownership isolation', () => {
  let alice: ReturnType<typeof request.agent>
  let bob: ReturnType<typeof request.agent>
  let assetId: string
  let matchId: string

  it('fingerprints, scans, matches at L3, drafts a notice and records a case', async () => {
    alice = await signIn('alice@example.com')
    bob = await signIn('bob@example.com')
    assetId = await upload(alice, original, 'Night Orbit')
    await drain()
    const asset = await alice.get(`/api/assets/${assetId}`).expect(200)
    expect(asset.body.fp_status).toBe('ready')
    expect(asset.body.frame_count).toBeGreaterThan(20)

    const scan = await alice.post('/api/scans').set('origin', ORIGIN).send({}).expect(201)
    await drain()
    const s = await alice.get(`/api/scans/${scan.body.id}`).expect(200)
    expect(s.body.status).toBe('done')

    const matches = await alice.get('/api/matches').expect(200)
    expect(matches.body).toHaveLength(1)
    expect(matches.body[0].evidence).toBe('L3')
    matchId = matches.body[0].id

    const detail = await alice.get(`/api/matches/${matchId}`).expect(200)
    expect(detail.body.pairs.length).toBeGreaterThan(0)
    await alice.get(detail.body.pairs[0].candidateFrame).expect(200).expect('content-type', 'image/jpeg')

    const drafts = await alice.post('/api/notices/draft').set('origin', ORIGIN).send({ match_ids: [matchId] }).expect(200)
    expect(drafts.body[0].notice_text).toContain('{{NAME}}')
    // Identity filled in by the client must never reach the server.
    await alice.post('/api/cases').set('origin', ORIGIN).send({ match_ids: [matchId], route_id: 'google_search', notice_text: 'x'.repeat(60), attest_good_faith: true, attest_perjury: true }).expect(400)
    const c = await alice.post('/api/cases').set('origin', ORIGIN)
      .send({ match_ids: [matchId], route_id: 'google_search', notice_text: drafts.body[0].notice_text, attest_good_faith: true, attest_perjury: true }).expect(201)
    // A double submit must not open a second case.
    await alice.post('/api/cases').set('origin', ORIGIN)
      .send({ match_ids: [matchId], route_id: 'google_search', notice_text: drafts.body[0].notice_text, attest_good_faith: true, attest_perjury: true }).expect(409)
    const m = await alice.get(`/api/matches/${matchId}`).expect(200)
    expect(m.body.status).toBe('actioned')
    expect(m.body.case.id).toBe(c.body.id)
  })

  it('bob cannot see or change anything of alice', async () => {
    const [c] = await sql<{ id: string }[]>`SELECT id FROM cases LIMIT 1`
    await bob.get(`/api/assets/${assetId}`).expect(404)
    await bob.patch(`/api/assets/${assetId}`).set('origin', ORIGIN).send({ title: 'mine' }).expect(404)
    await bob.delete(`/api/assets/${assetId}`).set('origin', ORIGIN).expect(404)
    await bob.post('/api/terms').set('origin', ORIGIN).send({ asset_id: assetId, term: 'stolen' }).expect(404)
    await bob.get(`/api/frames/a/${assetId}/0`).expect(404)
    await bob.get(`/api/matches/${matchId}`).expect(404)
    expect((await bob.get('/api/matches').expect(200)).body).toHaveLength(0)
    expect((await bob.get('/api/assets').expect(200)).body).toHaveLength(0)
    expect((await bob.patch('/api/matches').set('origin', ORIGIN).send({ ids: [matchId], status: 'dismissed' }).expect(200)).body.updated).toBe(0)
    await bob.post('/api/notices/draft').set('origin', ORIGIN).send({ match_ids: [matchId] }).expect(404)
    await bob.get(`/api/cases/${c!.id}`).expect(404)
    await bob.post(`/api/cases/${c!.id}/recheck`).set('origin', ORIGIN).expect(404)
    await bob.post('/api/scans').set('origin', ORIGIN).send({ asset_ids: [assetId] }).expect(409)
    // Bob cannot register alice's upload key as his own asset.
    const [a] = await sql<{ storage_key: string }[]>`SELECT storage_key FROM assets WHERE id = ${assetId}`
    await bob.post('/api/assets').set('origin', ORIGIN).send({ title: 'x', kind: 'video', upload_key: a!.storage_key, ownership_attested: true }).expect(403)
    expect((await alice.get(`/api/assets/${assetId}`).expect(200)).body.title).toBe('Night Orbit')
  })
})
