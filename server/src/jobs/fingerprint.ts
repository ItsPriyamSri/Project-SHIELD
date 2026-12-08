import { createHash } from 'node:crypto'
import { sql } from '../db.ts'
import { config } from '../config.ts'
import { probe } from '../media/ffmpeg.ts'
import { CHUNK_S, indexImage, indexVideoChunk } from '../media/index.ts'
import { toTempFile } from '../storage/index.ts'
import { enqueue } from './queue.ts'

type Payload = { asset_id: string; chunk?: number }

/** A permanent problem with the file itself: no retry. */
export class FingerprintRejected extends Error {}

/**
 * chunk undefined: probe the original, then fan out one job per 10-minute chunk (images: index directly).
 * chunk n: fingerprint that chunk; the job that finishes the last chunk marks the asset ready.
 */
export async function fingerprintAsset(p: Payload) {
  const [asset] = await sql<{ id: string; kind: string; storage_key: string | null }[]>`
    SELECT id, kind, storage_key FROM assets WHERE id = ${p.asset_id}`
  if (!asset?.storage_key) return // deleted meanwhile
  const file = await toTempFile(asset.storage_key)
  try {
    if (p.chunk === undefined) {
      const info = await probe(file.path).catch((e: unknown) => { throw new FingerprintRejected(`Unreadable file: ${String(e).slice(0, 120)}`) })
      if (info.kind !== asset.kind) throw new FingerprintRejected(`This file is ${info.kind === 'image' ? 'an image' : 'a video'}, but was added as ${asset.kind === 'image' ? 'an image' : 'a video'}`)
      if (info.kind === 'video' && info.durationS > config.MAX_VIDEO_SECONDS) throw new FingerprintRejected('Video is longer than this instance allows')
      if (info.kind === 'image') {
        await sql`UPDATE assets SET fp_status = 'processing', fp_chunks = 1, fp_chunks_done = 0 WHERE id = ${asset.id}`
        await indexImage(asset.id, file.path)
        await finishChunk(asset.id)
        return
      }
      const chunks = Math.max(1, Math.ceil(info.durationS / CHUNK_S))
      await sql`UPDATE assets SET fp_status = 'processing', duration_s = ${info.durationS}, fp_chunks = ${chunks}, fp_chunks_done = 0 WHERE id = ${asset.id}`
      for (let c = 0; c < chunks; c++) await enqueue('fingerprint_asset', { asset_id: asset.id, chunk: c }, { dedupeKey: `fp:${asset.id}:${c}` })
      return
    }
    await indexVideoChunk(asset.id, file.path, p.chunk * CHUNK_S, CHUNK_S)
    await finishChunk(asset.id)
  } finally {
    await file.cleanup()
  }
}

async function finishChunk(assetId: string) {
  const [a] = await sql<{ fp_chunks: number; fp_chunks_done: number }[]>`
    UPDATE assets SET fp_chunks_done = fp_chunks_done + 1 WHERE id = ${assetId} RETURNING fp_chunks, fp_chunks_done`
  if (!a || a.fp_chunks_done < a.fp_chunks) return
  const [s] = await sql<{ n: number; first: string | null }[]>`
    SELECT count(*)::int AS n, min(embedding::text) AS first FROM asset_frames WHERE asset_id = ${assetId}`
  if (!s?.n) {
    await markFingerprintFailed(assetId, 'No frames could be read from this file')
    return
  }
  const hash = createHash('sha256').update(s.first ?? assetId).digest('hex').slice(0, 16)
  await sql`UPDATE assets SET fp_status = 'ready', fp_hash = ${hash}, fp_error = NULL WHERE id = ${assetId}`
}

export async function markFingerprintFailed(assetId: string, reason: string) {
  await sql`UPDATE assets SET fp_status = 'failed', fp_error = ${reason.slice(0, 300)} WHERE id = ${assetId}`
}
