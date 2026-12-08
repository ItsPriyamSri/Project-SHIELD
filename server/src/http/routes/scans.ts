import { Router } from 'express'
import { z } from 'zod'
import { StartScan } from '@shield/shared'
import { config } from '../../config.ts'
import { sql } from '../../db.ts'
import { enqueue } from '../../jobs/queue.ts'
import { spend } from '../../sources/index.ts'
import { HttpError, notFound, parse, uid } from '../core.ts'

export const scansRouter = Router()

scansRouter.post('/scans', async (req, res) => {
  const owner = uid(req)
  const b = parse(StartScan, req.body ?? {})
  const assets = await sql<{ id: string }[]>`
    SELECT id FROM assets WHERE owner_id = ${owner} AND fp_status = 'ready'
    ${b.asset_ids ? sql`AND id = ANY(${b.asset_ids}::uuid[])` : sql``}`
  if (assets.length === 0) throw new HttpError(409, 'Nothing ready to scan yet. Wait for fingerprints to finish.')
  if (!(await spend(owner, 'scan', config.DAILY_SCANS))) throw new HttpError(429, `Daily scan limit reached (${config.DAILY_SCANS}). Try again tomorrow.`)
  const scan = await sql.begin(async (tx) => {
    const [s] = await tx<{ id: string }[]>`INSERT INTO scans (owner_id, trigger, pending) VALUES (${owner}, 'manual', ${assets.length}) RETURNING id`
    for (const a of assets) await enqueue('scan_asset', { scan_id: s!.id, asset_id: a.id, owner_id: owner }, { dedupeKey: `scan:${s!.id}:${a.id}`, tx })
    return s!
  })
  res.status(201).json({ id: scan.id, assets: assets.length })
})

scansRouter.get('/scans', async (req, res) => {
  res.json(await sql`
    SELECT s.id, s.trigger, s.status, s.counts, s.errors, s.pending, s.started_at, s.finished_at,
      (SELECT count(*)::int FROM matches m WHERE m.scan_id = s.id AND m.owner_id = s.owner_id) AS matches
    FROM scans s WHERE s.owner_id = ${uid(req)} ORDER BY s.started_at DESC LIMIT 30`)
})

scansRouter.get('/scans/:id', async (req, res) => {
  const [s] = await sql`
    SELECT id, trigger, status, counts, errors, pending, started_at, finished_at FROM scans
    WHERE id = ${parse(z.string().uuid(), req.params.id)} AND owner_id = ${uid(req)}`
  if (!s) throw notFound()
  res.json(s)
})
