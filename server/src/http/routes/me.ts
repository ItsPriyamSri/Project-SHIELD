import { Router } from 'express'
import { UpdateMe, type Me } from '@shield/shared'
import { config } from '../../config.ts'
import { sql } from '../../db.ts'
import { llmConfigured } from '../../llm.ts'
import { sourceStatus } from '../../sources/index.ts'
import { deleteAssetFiles } from './library.ts'
import { notFound, parse, uid } from '../core.ts'
import { destroySession } from '../session.ts'

export const meRouter = Router()

async function me(id: string): Promise<Me> {
  const [u] = await sql<Omit<Me, 'instance'>[]>`
    SELECT id, email, name, workspace_mode, experience, scan_frequency, lens_enabled, llm_enabled, density, youtube_channel
    FROM users WHERE id = ${id}`
  if (!u) throw notFound()
  return { ...u, instance: { selfHosted: config.STORAGE_DRIVER === 'local', llmConfigured: llmConfigured(), sources: sourceStatus() } }
}

meRouter.get('/me', async (req, res) => { res.json(await me(uid(req))) })

meRouter.patch('/me', async (req, res) => {
  const b = parse(UpdateMe, req.body)
  const id = uid(req)
  const cols = Object.keys(b)
  if (cols.length) await sql`UPDATE users SET ${sql(b as Record<string, unknown>, cols as never)} WHERE id = ${id}`
  res.json(await me(id))
})

/** Delete the account and everything it owns (FK cascades), then the stored originals. */
meRouter.delete('/me', async (req, res) => {
  const id = uid(req)
  const assets = await sql<{ id: string; storage_key: string | null }[]>`SELECT id, storage_key FROM assets WHERE owner_id = ${id}`
  await sql`DELETE FROM users WHERE id = ${id}`
  await destroySession(req, res)
  for (const a of assets) await deleteAssetFiles(a)
  res.json({ ok: true })
})
