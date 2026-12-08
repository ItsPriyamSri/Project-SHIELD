import { createHash } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { sql, vec } from '../db.ts'
import { storage, makeTempDir } from '../storage/index.ts'
import { descriptor } from './descriptor.ts'
import { imageFrame, imageThumb, sampleVideo } from './ffmpeg.ts'

/**
 * Media handlers (design/media-pipelines.md). Every kind becomes features at positions:
 *   video: SSCD vector per sampled frame, pos = ms        image: SSCD vector of the picture (+ mirror / tiles)
 * Audio and PDF plug in here later with their own tables.
 */
export const CHUNK_S = 600 // 10-minute fingerprint chunks: one job each

export const frameKey = (scope: 'a' | 'c', id: string, name: string) => `f/${scope}/${id}/${name}.jpg`
export const mediaHash = (url: string) => createHash('sha256').update(url).digest('hex').slice(0, 16)

async function insertAssetFrames(assetId: string, poss: number[], vecs: Float32Array[]) {
  if (poss.length === 0) return
  await sql`
    INSERT INTO asset_frames (asset_id, pos, embedding)
    SELECT ${assetId}, p, e::vector FROM unnest(${poss}::int[], ${vecs.map(vec)}::text[]) AS t(p, e)
    ON CONFLICT DO NOTHING`
}

/** Fingerprint one 10-minute chunk of an original video. Returns frames written. */
export async function indexVideoChunk(assetId: string, path: string, startS: number, durationS: number) {
  const { describe } = await descriptor()
  const tmp = await makeTempDir()
  try {
    const frames: { pos: number; rgb: Buffer; jpeg: number }[] = []
    await sampleVideo(path, { startS, durationS, jpegDir: tmp.dir }, (f) => { frames.push({ pos: f.posMs, rgb: f.rgb, jpeg: f.jpegIndex }) })
    const vecs = await describe(frames.map((f) => f.rgb))
    await insertAssetFrames(assetId, frames.map((f) => f.pos), vecs)
    for (const f of frames) {
      const jpg = await readFile(join(tmp.dir, String(f.jpeg).padStart(6, '0') + '.jpg')).catch(() => null)
      if (jpg) await storage.put(frameKey('a', assetId, String(f.pos)), jpg, 'image/jpeg')
    }
    return frames.length
  } finally {
    await tmp.cleanup()
  }
}

/** Fingerprint an original image: the picture and its mirror (pos 0 and 1). */
export async function indexImage(assetId: string, path: string) {
  const { describe } = await descriptor()
  const [plain, mirror] = await Promise.all([imageFrame(path), imageFrame(path, 'hflip')])
  await insertAssetFrames(assetId, [0, 1], await describe([plain, mirror]))
  const tmp = await makeTempDir()
  try {
    const out = join(tmp.dir, 't.jpg')
    await imageThumb(path, out)
    await storage.put(frameKey('a', assetId, '0'), await readFile(out), 'image/jpeg')
  } finally {
    await tmp.cleanup()
  }
}

export type CandidateSample = { url: string; kind: 'video' | 'image'; path: string }

/**
 * Fingerprint downloaded candidate media. Images are indexed whole plus as 2x2 tiles (tile 0..3) so an original
 * inside a screenshot or collage still matches. Video samples get the same 1 fps + scene-change sampling.
 */
export async function indexCandidate(candidateId: string, samples: CandidateSample[]) {
  const { describe } = await descriptor()
  const rows: { url: string; kind: string; pos: number; tile: number; v: Float32Array }[] = []
  for (const s of samples) {
    const h = mediaHash(s.url)
    if (s.kind === 'image') {
      const crops = ['', 'crop=iw/2:ih/2:0:0', 'crop=iw/2:ih/2:iw/2:0', 'crop=iw/2:ih/2:0:ih/2', 'crop=iw/2:ih/2:iw/2:ih/2']
      const frames = await Promise.all(crops.map((c) => imageFrame(s.path, c)))
      const vecs = await describe(frames)
      vecs.forEach((v, i) => rows.push({ url: s.url, kind: 'image', pos: 0, tile: i - 1, v }))
      const tmp = await makeTempDir()
      try {
        const out = join(tmp.dir, 't.jpg')
        await imageThumb(s.path, out)
        await storage.put(frameKey('c', candidateId, `${h}_0`), await readFile(out), 'image/jpeg')
      } finally { await tmp.cleanup() }
    } else {
      const tmp = await makeTempDir()
      try {
        const frames: { pos: number; rgb: Buffer; jpeg: number }[] = []
        await sampleVideo(s.path, { startS: 0, durationS: 3600, jpegDir: tmp.dir, maxFrames: 400 }, (f) => { frames.push({ pos: f.posMs, rgb: f.rgb, jpeg: f.jpegIndex }) })
        const vecs = await describe(frames.map((f) => f.rgb))
        frames.forEach((f, i) => rows.push({ url: s.url, kind: 'video', pos: f.pos, tile: -1, v: vecs[i]! }))
        for (const f of frames) {
          const jpg = await readFile(join(tmp.dir, String(f.jpeg).padStart(6, '0') + '.jpg')).catch(() => null)
          if (jpg) await storage.put(frameKey('c', candidateId, `${h}_${f.pos}`), jpg, 'image/jpeg')
        }
      } finally { await tmp.cleanup() }
    }
  }
  if (rows.length === 0) return 0
  await sql`
    INSERT INTO candidate_frames (candidate_id, media_url, media_kind, pos, tile, embedding)
    SELECT ${candidateId}, u, k, p, t, e::vector
    FROM unnest(${rows.map((r) => r.url)}::text[], ${rows.map((r) => r.kind)}::text[], ${rows.map((r) => r.pos)}::int[],
                ${rows.map((r) => r.tile)}::int[], ${rows.map((r) => vec(r.v))}::text[]) AS t(u, k, p, t, e)
    ON CONFLICT DO NOTHING`
  return rows.length
}
