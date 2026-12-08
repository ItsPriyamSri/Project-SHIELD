import { z } from 'zod'
import { sql } from '../db.ts'
import { log, errInfo } from '../log.ts'
import { safeGet } from '../net/download.ts'
import { storage } from '../storage/index.ts'
import { enqueue } from './queue.ts'

const MAX_VIDEOS = 50
const Channels = z.object({
  items: z.array(z.object({
    id: z.string(),
    snippet: z.object({ title: z.string() }),
    contentDetails: z.object({ relatedPlaylists: z.object({ uploads: z.string() }) }),
  })).default([]),
})
const Thumb = z.object({ url: z.string().url() }).optional()
const Items = z.object({
  items: z.array(z.object({
    snippet: z.object({
      title: z.string(),
      publishedAt: z.string().optional(),
      resourceId: z.object({ videoId: z.string().regex(/^[\w-]{6,20}$/) }),
      thumbnails: z.object({ maxres: Thumb, standard: Thumb, high: Thumb, medium: Thumb, default: Thumb }).partial(),
    }),
  })).default([]),
})

async function yt(path: string, token: string) {
  const r = await fetch(`https://www.googleapis.com/youtube/v3/${path}`, { headers: { authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(15_000) })
  if (!r.ok) throw new Error(`YouTube API HTTP ${r.status}`)
  return r.json() as Promise<unknown>
}

/**
 * FR-20: register the signed-in user's own uploads as image assets (their thumbnails), ownership 'verified'.
 * The OAuth token is used for these two calls only and never stored.
 */
export async function importYouTubeChannel(ownerId: string, token: string) {
  const ch = Channels.parse(await yt('channels?part=snippet,contentDetails&mine=true', token)).items[0]
  if (!ch) return 0
  await sql`UPDATE users SET youtube_channel = ${sql.json({ id: ch.id, title: ch.snippet.title })} WHERE id = ${ownerId}`
  const list = Items.parse(await yt(`playlistItems?part=snippet&maxResults=${MAX_VIDEOS}&playlistId=${encodeURIComponent(ch.contentDetails.relatedPlaylists.uploads)}`, token))

  let added = 0
  for (const it of list.items) {
    const s = it.snippet
    const key = `yt/${ownerId}/${s.resourceId.videoId}.jpg`
    const [exists] = await sql`SELECT 1 FROM assets WHERE owner_id = ${ownerId} AND storage_key = ${key}`
    const thumb = s.thumbnails.maxres ?? s.thumbnails.standard ?? s.thumbnails.high ?? s.thumbnails.medium ?? s.thumbnails.default
    if (exists || !thumb) continue
    try {
      const r = await safeGet(thumb.url, { maxBytes: 5 * 1024 ** 2, timeoutMs: 20_000, accept: 'image/*' })
      if (r.status !== 200 || !r.body) continue
      await storage.put(key, r.body, 'image/jpeg')
      const [a] = await sql<{ id: string }[]>`
        INSERT INTO assets (owner_id, kind, title, storage_key, mime, size_bytes, ownership, year)
        VALUES (${ownerId}, 'image', ${s.title.slice(0, 300)}, ${key}, 'image/jpeg', ${r.bytes}, 'verified',
                ${s.publishedAt ? Number(s.publishedAt.slice(0, 4)) : null})
        RETURNING id`
      await enqueue('fingerprint_asset', { asset_id: a!.id }, { dedupeKey: `fp:${a!.id}` })
      added++
    } catch (e) {
      log.warn('youtube thumbnail import failed', { video: s.resourceId.videoId, ...errInfo(e) })
    }
  }
  log.info('youtube import', { owner: ownerId, added })
  return added
}
