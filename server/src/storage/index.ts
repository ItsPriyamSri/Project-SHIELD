import { createReadStream, createWriteStream } from 'node:fs'
import { mkdir, mkdtemp, rm, stat, writeFile, unlink } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { dirname, join, resolve, sep } from 'node:path'
import { Readable } from 'node:stream'
import { pipeline } from 'node:stream/promises'
import { S3Client, PutObjectCommand, GetObjectCommand, HeadObjectCommand, DeleteObjectCommand, DeleteObjectsCommand, ListObjectsV2Command } from '@aws-sdk/client-s3'
import { getSignedUrl } from '@aws-sdk/s3-request-presigner'
import { config } from '../config.ts'
import { hmac, safeEqual } from '../http/cookies.ts'

/** One small interface; local disk for self-host/dev, S3-compatible (Railway Bucket) for hosted (ADR-0007). */
export interface Storage {
  /** URL the browser PUTs the file to. Size and type are bound into the signature. */
  presignPut(key: string, mime: string, size: number): Promise<string>
  put(key: string, body: Buffer, mime: string): Promise<void>
  get(key: string): Promise<Readable | null>
  size(key: string): Promise<number | null>
  delete(key: string): Promise<void>
  /** Delete every object under a prefix ending in '/', e.g. an asset's frame thumbnails. */
  deletePrefix(prefix: string): Promise<void>
}

const PUT_TTL_S = 15 * 60

class LocalStorage implements Storage {
  root = resolve(config.STORAGE_DIR)
  path(key: string) {
    const p = resolve(this.root, key)
    if (!p.startsWith(this.root + sep)) throw new Error('storage key escapes root')
    return p
  }
  async presignPut(key: string, mime: string, size: number) {
    const exp = Math.floor(Date.now() / 1000) + PUT_TTL_S
    const sig = hmac(`${key}|${mime}|${size}|${exp}`)
    const q = new URLSearchParams({ mime, size: String(size), exp: String(exp), sig })
    return `/api/uploads/${key}?${q}`
  }
  verify(key: string, mime: string, size: number, exp: number, sig: string) {
    return exp > Date.now() / 1000 && safeEqual(sig, hmac(`${key}|${mime}|${size}|${exp}`))
  }
  async writeStream(key: string, body: Readable, maxBytes: number) {
    const p = this.path(key)
    await mkdir(dirname(p), { recursive: true })
    let n = 0
    const limit = new (await import('node:stream')).Transform({
      transform(chunk: Buffer, _e, cb) {
        n += chunk.length
        cb(n > maxBytes ? new Error('upload larger than declared size') : null, chunk)
      },
    })
    try {
      await pipeline(body, limit, createWriteStream(p))
    } catch (e) {
      await unlink(p).catch(() => undefined)
      throw e
    }
    return n
  }
  async put(key: string, body: Buffer) {
    const p = this.path(key)
    await mkdir(dirname(p), { recursive: true })
    await writeFile(p, body)
  }
  async get(key: string) {
    try { await stat(this.path(key)) } catch { return null }
    return createReadStream(this.path(key))
  }
  async size(key: string) {
    try { return (await stat(this.path(key))).size } catch { return null }
  }
  async delete(key: string) { await rm(this.path(key), { force: true }) }
  async deletePrefix(prefix: string) { await rm(this.path(prefix), { recursive: true, force: true }) }
}

class S3Storage implements Storage {
  bucket = config.S3_BUCKET!
  client = new S3Client({
    endpoint: config.S3_ENDPOINT,
    region: config.S3_REGION,
    forcePathStyle: true,
    credentials: { accessKeyId: config.S3_ACCESS_KEY_ID!, secretAccessKey: config.S3_SECRET_ACCESS_KEY! },
  })
  presignPut(key: string, mime: string, size: number) {
    return getSignedUrl(this.client, new PutObjectCommand({ Bucket: this.bucket, Key: key, ContentType: mime, ContentLength: size }), {
      expiresIn: PUT_TTL_S,
      signableHeaders: new Set(['content-type', 'content-length']),
    })
  }
  async put(key: string, body: Buffer, mime: string) {
    await this.client.send(new PutObjectCommand({ Bucket: this.bucket, Key: key, Body: body, ContentType: mime }))
  }
  async get(key: string) {
    try {
      const r = await this.client.send(new GetObjectCommand({ Bucket: this.bucket, Key: key }))
      return r.Body as Readable
    } catch (e) {
      if ((e as { name?: string }).name === 'NoSuchKey') return null
      throw e
    }
  }
  async size(key: string) {
    try {
      return (await this.client.send(new HeadObjectCommand({ Bucket: this.bucket, Key: key }))).ContentLength ?? null
    } catch (e) {
      if ((e as { $metadata?: { httpStatusCode?: number } }).$metadata?.httpStatusCode === 404) return null
      throw e
    }
  }
  async delete(key: string) { await this.client.send(new DeleteObjectCommand({ Bucket: this.bucket, Key: key })) }
  async deletePrefix(prefix: string) {
    for (;;) {
      const r = await this.client.send(new ListObjectsV2Command({ Bucket: this.bucket, Prefix: prefix, MaxKeys: 1000 }))
      const keys = (r.Contents ?? []).flatMap((o) => (o.Key ? [{ Key: o.Key }] : []))
      if (!keys.length) return
      await this.client.send(new DeleteObjectsCommand({ Bucket: this.bucket, Delete: { Objects: keys } }))
    }
  }
}

export const storage: Storage = config.STORAGE_DRIVER === 's3' ? new S3Storage() : new LocalStorage()
export const localStorage = storage instanceof LocalStorage ? storage : null

/** Copy an object to a private temp dir for ffmpeg. Caller must call cleanup(). */
export async function toTempFile(key: string): Promise<{ path: string; cleanup: () => Promise<void> }> {
  const dir = await mkdtemp(join(tmpdir(), 'shield-'))
  const cleanup = () => rm(dir, { recursive: true, force: true })
  try {
    const body = await storage.get(key)
    if (!body) throw new Error(`object missing: ${key}`)
    const path = join(dir, 'original')
    await pipeline(body, createWriteStream(path))
    return { path, cleanup }
  } catch (e) {
    await cleanup()
    throw e
  }
}

export async function makeTempDir() {
  const dir = await mkdtemp(join(tmpdir(), 'shield-'))
  return { dir, cleanup: () => rm(dir, { recursive: true, force: true }) }
}

export { Readable }

/**
 * Time-limited public URL for one stored frame (used only for the opt-in Lens source, which needs a URL Google can fetch).
 * Served by GET /api/frames/public/... without a session; the signature binds key and expiry.
 */
export function publicFrameUrl(key: string, ttlS = 3600) {
  const exp = Math.floor(Date.now() / 1000) + ttlS
  const q = new URLSearchParams({ exp: String(exp), sig: hmac(`frame|${key}|${exp}`) })
  return `${config.PUBLIC_URL}/api/frames/public/${key}?${q}`
}

export function verifyFrameSig(key: string, exp: number, sig: string) {
  return exp > Date.now() / 1000 && safeEqual(sig, hmac(`frame|${key}|${exp}`))
}
