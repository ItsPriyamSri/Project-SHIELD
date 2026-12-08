import { lookup } from 'node:dns/promises'
import { createWriteStream } from 'node:fs'
import { isIP, BlockList } from 'node:net'
import { join } from 'node:path'
import { Readable, Transform } from 'node:stream'
import { pipeline } from 'node:stream/promises'
import { Agent, request } from 'undici'

/**
 * The only code that fetches candidate URLs (PRD §10.5 SSRF):
 * http(s) only, DNS resolved once and the socket pinned to that IP, private/loopback/link-local/metadata ranges
 * blocked, every redirect re-validated, size and time caps.
 */
const blocked = new BlockList()
for (const [net, prefix] of [
  ['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8], ['169.254.0.0', 16], ['172.16.0.0', 12],
  ['192.0.0.0', 24], ['192.0.2.0', 24], ['192.168.0.0', 16], ['198.18.0.0', 15], ['198.51.100.0', 24],
  ['203.0.113.0', 24], ['224.0.0.0', 4], ['240.0.0.0', 4], ['192.88.99.0', 24],
] as const) blocked.addSubnet(net, prefix, 'ipv4')
for (const [net, prefix] of [['::', 128], ['::1', 128], ['fc00::', 7], ['fe80::', 10], ['ff00::', 8], ['64:ff9b::', 96], ['64:ff9b:1::', 48], ['2001:db8::', 32],
  ['::', 96] /* IPv4-compatible */, ['2002::', 16] /* 6to4 */, ['2001::', 32] /* Teredo */] as const) {
  blocked.addSubnet(net, prefix, 'ipv6')
}

export class BlockedUrlError extends Error {}

export function isPublicIp(ip: string): boolean {
  const v = isIP(ip)
  if (v === 0) return false
  if (v === 6 && ip.toLowerCase().startsWith('::ffff:')) return isPublicIp(ip.slice(7)) // IPv4-mapped
  return !blocked.check(ip, v === 4 ? 'ipv4' : 'ipv6')
}

/** Test hook: lets the e2e fixture server on localhost through. Never set in production (see config.ts). */
const allowLoopback = () => process.env.NODE_ENV !== 'production' && process.env.FIXTURE_SOURCES === '1'

async function resolvePublic(url: URL): Promise<string> {
  if (url.protocol !== 'http:' && url.protocol !== 'https:') throw new BlockedUrlError(`scheme not allowed: ${url.protocol}`)
  if (url.username || url.password) throw new BlockedUrlError('credentials in URL not allowed')
  const host = url.hostname.replace(/^\[|\]$/g, '')
  const addrs = isIP(host) ? [{ address: host }] : await lookup(host, { all: true, verbatim: true })
  const ok = addrs.find((a) => isPublicIp(a.address) || (allowLoopback() && (a.address === '127.0.0.1' || a.address === '::1')))
  if (!ok || addrs.some((a) => !isPublicIp(a.address) && !(allowLoopback() && (a.address === '127.0.0.1' || a.address === '::1')))) {
    throw new BlockedUrlError(`address not allowed for ${host}`)
  }
  return ok.address
}

export type Fetched = { status: number; finalUrl: string; contentType: string; bytes: number }

/**
 * GET a URL into dest (file path) or memory. maxBytes stops the download (not an error: partial samples are fine
 * for video). Range lets callers sample a window of a seekable file.
 */
export async function safeGet(rawUrl: string, opts: { dest?: string; maxBytes: number; timeoutMs?: number; range?: [number, number]; accept?: string }) {
  let url = new URL(rawUrl)
  const deadline = AbortSignal.timeout(opts.timeoutMs ?? 30_000)
  for (let hop = 0; hop < 5; hop++) {
    const ip = await resolvePublic(url)
    const agent = new Agent({
      connect: { lookup: (_h, _o, cb) => cb(null, [{ address: ip, family: isIP(ip) }] as never) },
      headersTimeout: 15_000,
      bodyTimeout: 15_000,
    })
    try {
      const res = await request(url, {
        method: 'GET',
        dispatcher: agent,
        signal: deadline,
        headers: {
          'user-agent': 'ShieldBot/1.0 (+copyright verification; samples only)',
          accept: opts.accept ?? '*/*',
          ...(opts.range ? { range: `bytes=${opts.range[0]}-${opts.range[1]}` } : {}),
        },
      })
      if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
        res.body.destroy()
        url = new URL(String(res.headers.location), url) // re-validated at the top of the loop
        continue
      }
      const contentType = String(res.headers['content-type'] ?? '')
      let bytes = 0
      const chunks: Buffer[] = []
      const cap = new Transform({
        transform(chunk: Buffer, _e, cb) {
          const room = opts.maxBytes - bytes
          if (room <= 0) { this.push(null); return cb() }
          const piece = chunk.length > room ? chunk.subarray(0, room) : chunk
          bytes += piece.length
          if (!opts.dest) chunks.push(piece)
          cb(null, piece)
          if (bytes >= opts.maxBytes) { res.body.destroy(); this.push(null) }
        },
      })
      const sink = opts.dest ? createWriteStream(opts.dest) : new (await import('node:stream')).Writable({ write: (_c, _e, cb) => cb() })
      await pipeline(res.body as Readable, cap, sink).catch((e: unknown) => {
        // body destroyed on purpose after reaching the cap
        if (bytes < opts.maxBytes) throw e
      })
      return { status: res.statusCode, finalUrl: url.toString(), contentType, bytes, body: opts.dest ? null : Buffer.concat(chunks) }
    } finally {
      await agent.close().catch(() => undefined)
    }
  }
  throw new BlockedUrlError('too many redirects')
}

export { join }
