import { randomUUID } from 'node:crypto'
import { readdir, realpath, stat } from 'node:fs/promises'
import { createReadStream } from 'node:fs'
import { extname, resolve, sep } from 'node:path'
import { Router, type Request } from 'express'
import { z } from 'zod'
import { AddTerm, CreateAsset, CreateCollection, ImportFolder, UpdateAsset, UpdateTerm, UploadRequest } from '@shield/shared'
import { config } from '../../config.ts'
import { sql } from '../../db.ts'
import { log, errInfo } from '../../log.ts'
import { enqueue } from '../../jobs/queue.ts'
import { localStorage, storage } from '../../storage/index.ts'
import { HttpError, notFound, parse, uid } from '../core.ts'

export const libraryRouter = Router()
const Id = z.string().uuid()
const pid = (req: Request) => parse(Id, req.params.id)
const IMAGE_MAX = 50 * 1024 ** 2

async function ownCollection(owner: string, id: string | null | undefined) {
  if (!id) return
  const [c] = await sql`SELECT 1 FROM collections WHERE id = ${id} AND owner_id = ${owner}`
  if (!c) throw notFound()
}

// ---- Collections ----
libraryRouter.get('/collections', async (req, res) => {
  res.json(await sql`
    SELECT c.*, count(a.id)::int AS asset_count,
      count(a.id) FILTER (WHERE a.fp_status = 'ready')::int AS ready_count
    FROM collections c LEFT JOIN assets a ON a.collection_id = c.id AND a.owner_id = c.owner_id
    WHERE c.owner_id = ${uid(req)} GROUP BY c.id ORDER BY c.created_at DESC`)
})

libraryRouter.post('/collections', async (req, res) => {
  const b = parse(CreateCollection, req.body)
  const [c] = await sql`
    INSERT INTO collections (owner_id, kind, title, aliases, year, language)
    VALUES (${uid(req)}, ${b.kind}, ${b.title}, ${b.aliases}, ${b.year ?? null}, ${b.language ?? null}) RETURNING *`
  await enqueue('suggest_terms', { owner_id: uid(req), collection_id: c!.id })
  res.status(201).json(c)
})

libraryRouter.patch('/collections/:id', async (req, res) => {
  const b = parse(CreateCollection.partial().strict(), req.body)
  const [c] = await sql`
    UPDATE collections SET title = coalesce(${b.title ?? null}, title), aliases = coalesce(${b.aliases ?? null}, aliases),
      year = coalesce(${b.year ?? null}, year), language = coalesce(${b.language ?? null}, language)
    WHERE id = ${pid(req)} AND owner_id = ${uid(req)} RETURNING *`
  if (!c) throw notFound()
  res.json(c)
})

libraryRouter.delete('/collections/:id', async (req, res) => {
  const r = await sql`DELETE FROM collections WHERE id = ${pid(req)} AND owner_id = ${uid(req)}`
  if (!r.count) throw notFound()
  res.status(204).end()
})

// ---- Uploads: the browser PUTs straight to storage (bucket or local signed route) ----
libraryRouter.post('/uploads', async (req, res) => {
  const b = parse(UploadRequest, req.body)
  const max = b.mime.startsWith('image/') ? Math.min(IMAGE_MAX, config.MAX_UPLOAD_BYTES) : config.MAX_UPLOAD_BYTES
  if (b.size > max) throw new HttpError(413, `File is larger than this instance allows (${Math.round(max / 1024 ** 2)} MB)`)
  const key = `u/${uid(req)}/${randomUUID()}`
  res.json({ key, url: await storage.presignPut(key, b.mime, b.size), headers: { 'content-type': b.mime } })
})

/** Local driver only: the signed PUT target. Signature binds key, type, size and expiry; owner must match the session. */
libraryRouter.put('/uploads/u/:owner/:file', async (req, res) => {
  if (!localStorage) throw notFound()
  const key = `u/${parse(Id, req.params.owner)}/${parse(Id, req.params.file)}`
  const q = parse(z.object({ mime: z.string(), size: z.coerce.number().int().positive(), exp: z.coerce.number(), sig: z.string() }), req.query)
  if (req.params.owner !== uid(req) || !localStorage.verify(key, q.mime, q.size, q.exp, q.sig)) throw new HttpError(403, 'Upload link expired or invalid')
  if (req.headers['content-type'] !== q.mime) throw new HttpError(400, 'Content-Type does not match the upload request')
  const n = await localStorage.writeStream(key, req, q.size)
  if (n !== q.size) {
    await localStorage.delete(key)
    throw new HttpError(400, 'Upload size does not match the upload request')
  }
  res.status(200).json({ ok: true })
})

// ---- Assets ----
const AssetList = z.object({ collection_id: Id.optional() })
libraryRouter.get('/assets', async (req, res) => {
  const q = parse(AssetList, req.query)
  res.json(await sql`
    SELECT a.id, a.collection_id, a.position, a.kind, a.title, a.aliases, a.year, a.language, a.size_bytes, a.duration_s,
      a.ownership, a.fp_status, a.fp_hash, a.fp_chunks, a.fp_chunks_done, a.fp_error, a.last_scan_at, a.created_at,
      (SELECT min(pos) FROM asset_frames f WHERE f.asset_id = a.id) AS thumb_pos,
      (SELECT count(*)::int FROM matches m WHERE m.asset_id = a.id AND m.owner_id = a.owner_id AND m.status = 'new') AS new_matches,
      (SELECT count(*)::int FROM matches m WHERE m.asset_id = a.id AND m.owner_id = a.owner_id AND m.status IN ('new','confirmed')) AS open_matches
    FROM assets a WHERE a.owner_id = ${uid(req)} ${q.collection_id ? sql`AND a.collection_id = ${q.collection_id}` : sql``}
    ORDER BY a.collection_id NULLS FIRST, a.position NULLS LAST, a.created_at DESC`)
})

libraryRouter.get('/assets/:id', async (req, res) => {
  const owner = uid(req)
  const [a] = await sql`SELECT * FROM assets WHERE id = ${pid(req)} AND owner_id = ${owner}`
  if (!a) throw notFound()
  const frames = await sql<{ pos: number }[]>`SELECT pos FROM asset_frames WHERE asset_id = ${a.id} ORDER BY pos`
  const step = Math.max(1, Math.floor(frames.length / 12))
  res.json({ ...a, storage_key: undefined, frame_count: frames.length, preview: frames.filter((_, i) => i % step === 0).slice(0, 12).map((f) => `/api/frames/a/${a.id}/${f.pos}`) })
})

libraryRouter.post('/assets', async (req, res) => {
  const owner = uid(req)
  const b = parse(CreateAsset, req.body)
  if (!b.upload_key.startsWith(`u/${owner}/`)) throw new HttpError(403, 'Upload belongs to another account')
  await ownCollection(owner, b.collection_id)
  const size = await storage.size(b.upload_key)
  if (size === null) throw new HttpError(400, 'Upload not found. Upload the file first.')
  if (size > config.MAX_UPLOAD_BYTES) throw new HttpError(413, 'File is larger than this instance allows')
  const [used] = await sql`SELECT 1 FROM assets WHERE storage_key = ${b.upload_key}`
  if (used) throw new HttpError(409, 'This upload is already in your library')
  const [a] = await sql`
    INSERT INTO assets (owner_id, collection_id, position, kind, title, aliases, year, language, storage_key, size_bytes)
    VALUES (${owner}, ${b.collection_id ?? null}, ${b.position ?? null}, ${b.kind}, ${b.title}, ${b.aliases},
            ${b.year ?? null}, ${b.language ?? null}, ${b.upload_key}, ${size})
    RETURNING id, kind, title, fp_status`
  await enqueue('fingerprint_asset', { asset_id: a!.id }, { dedupeKey: `fp:${a!.id}` })
  await enqueue('suggest_terms', { owner_id: owner, asset_id: a!.id })
  await sql`INSERT INTO audit_log (owner_id, action, detail) VALUES (${owner}, 'asset_added', ${sql.json({ asset_id: a!.id, ownership_attested: true })})`
  res.status(201).json(a)
})

libraryRouter.patch('/assets/:id', async (req, res) => {
  const owner = uid(req)
  const b = parse(UpdateAsset, req.body)
  await ownCollection(owner, b.collection_id)
  const [a] = await sql`
    UPDATE assets SET title = coalesce(${b.title ?? null}, title), aliases = coalesce(${b.aliases ?? null}, aliases),
      collection_id = ${'collection_id' in b ? (b.collection_id ?? null) : sql`collection_id`},
      position = ${'position' in b ? (b.position ?? null) : sql`position`}
    WHERE id = ${pid(req)} AND owner_id = ${owner} RETURNING id, title, aliases, collection_id, position`
  if (!a) throw notFound()
  res.json(a)
})

/** Original plus frame thumbnails (f/a/<id>/). Failures are logged, not fatal: the rows are already gone. */
export async function deleteAssetFiles(a: { id: string; storage_key: string | null }) {
  const warn = (key: string) => (e: unknown) => log.warn('storage delete failed', { key, ...errInfo(e) })
  if (a.storage_key) await storage.delete(a.storage_key).catch(warn(a.storage_key))
  await storage.deletePrefix(`f/a/${a.id}/`).catch(warn(`f/a/${a.id}/`))
}

libraryRouter.delete('/assets/:id', async (req, res) => {
  const [a] = await sql<{ id: string; storage_key: string | null }[]>`DELETE FROM assets WHERE id = ${pid(req)} AND owner_id = ${uid(req)} RETURNING id, storage_key`
  if (!a) throw notFound()
  await deleteAssetFiles(a)
  res.status(204).end()
})

libraryRouter.post('/assets/:id/refingerprint', async (req, res) => {
  const [a] = await sql<{ id: string }[]>`
    UPDATE assets SET fp_status = 'pending', fp_error = NULL WHERE id = ${pid(req)} AND owner_id = ${uid(req)} AND fp_status = 'failed' RETURNING id`
  if (!a) throw new HttpError(409, 'Only a failed fingerprint can be retried')
  await sql`DELETE FROM jobs WHERE dedupe_key LIKE ${'fp:' + a.id + '%'} AND status IN ('done','failed')`
  await enqueue('fingerprint_asset', { asset_id: a.id }, { dedupeKey: `fp:${a.id}` })
  res.json({ ok: true })
})

// ---- Self-host folder import: files already on the server's disk under IMPORT_DIR ----
const MEDIA = /^\.(mp4|mov|mkv|webm|m4v|avi|jpe?g|png|webp|avif)$/i
libraryRouter.post('/assets/import', async (req, res) => {
  if (!localStorage) throw new HttpError(404, 'Folder import is only available on self-hosted instances')
  const owner = uid(req)
  const b = parse(ImportFolder, req.body)
  await ownCollection(owner, b.collection_id)
  const root = resolve(config.IMPORT_DIR)
  const dir = resolve(root, b.path)
  if (dir !== root && !dir.startsWith(root + sep)) throw new HttpError(400, 'Path must be inside the import folder')
  const realRoot = await realpath(root).catch(() => { throw new HttpError(400, 'Import folder not found') })
  const names = (await readdir(dir).catch(() => { throw new HttpError(400, 'Folder not found') }))
    .filter((n) => MEDIA.test(extname(n))).sort((x, y) => x.localeCompare(y, undefined, { numeric: true })).slice(0, 500)
  const created: string[] = []
  for (const [i, name] of names.entries()) {
    const path = await realpath(resolve(dir, name)).catch(() => null)
    if (!path || !path.startsWith(realRoot + sep)) continue // symlink escaping the import folder
    const s = await stat(path)
    if (!s.isFile() || s.size > config.MAX_UPLOAD_BYTES) continue
    const key = `u/${owner}/${randomUUID()}`
    await localStorage.writeStream(key, createReadStream(path), s.size)
    const kind = /^\.(jpe?g|png|webp|avif)$/i.test(extname(name)) ? 'image' : 'video'
    const [a] = await sql<{ id: string }[]>`
      INSERT INTO assets (owner_id, collection_id, position, kind, title, storage_key, size_bytes)
      VALUES (${owner}, ${b.collection_id ?? null}, ${b.collection_id ? i + 1 : null}, ${kind},
              ${name.replace(/\.[^.]+$/, '').replace(/[._]+/g, ' ').trim().slice(0, 300) || name}, ${key}, ${s.size})
      RETURNING id`
    await enqueue('fingerprint_asset', { asset_id: a!.id }, { dedupeKey: `fp:${a!.id}` })
    created.push(a!.id)
  }
  res.status(201).json({ created: created.length })
})

// ---- Search terms (on an asset or a collection) ----
const TermList = z.object({ asset_id: Id.optional(), collection_id: Id.optional() })
libraryRouter.get('/terms', async (req, res) => {
  const q = parse(TermList, req.query)
  res.json(await sql`
    SELECT id, asset_id, collection_id, term, source, approved FROM search_terms
    WHERE owner_id = ${uid(req)} AND (asset_id = ${q.asset_id ?? null} OR collection_id = ${q.collection_id ?? null}) ORDER BY source, term`)
})

libraryRouter.post('/terms', async (req, res) => {
  const owner = uid(req)
  const b = parse(AddTerm, req.body)
  const [target] = b.asset_id
    ? await sql`SELECT 1 FROM assets WHERE id = ${b.asset_id} AND owner_id = ${owner}`
    : await sql`SELECT 1 FROM collections WHERE id = ${b.collection_id!} AND owner_id = ${owner}`
  if (!target) throw notFound()
  const [t] = await sql`
    INSERT INTO search_terms (owner_id, asset_id, collection_id, term, source) VALUES (${owner}, ${b.asset_id ?? null}, ${b.collection_id ?? null}, ${b.term}, 'user')
    RETURNING id, asset_id, collection_id, term, source, approved`
  res.status(201).json(t)
})

libraryRouter.patch('/terms/:id', async (req, res) => {
  const b = parse(UpdateTerm, req.body)
  const [t] = await sql`UPDATE search_terms SET approved = ${b.approved} WHERE id = ${pid(req)} AND owner_id = ${uid(req)} RETURNING id, term, approved`
  if (!t) throw notFound()
  res.json(t)
})

libraryRouter.delete('/terms/:id', async (req, res) => {
  const r = await sql`DELETE FROM search_terms WHERE id = ${pid(req)} AND owner_id = ${uid(req)}`
  if (!r.count) throw notFound()
  res.status(204).end()
})
