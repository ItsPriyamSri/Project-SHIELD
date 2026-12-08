import { createHmac, timingSafeEqual } from 'node:crypto'
import type { Request, Response } from 'express'
import { config, isProd } from '../config.ts'

export function readCookie(req: Request, name: string): string | undefined {
  const header = req.headers.cookie
  if (!header) return undefined
  for (const part of header.split(';')) {
    const eq = part.indexOf('=')
    if (eq > 0 && part.slice(0, eq).trim() === name) {
      try { return decodeURIComponent(part.slice(eq + 1).trim()) } catch { return undefined }
    }
  }
  return undefined
}

export function setCookie(res: Response, name: string, value: string, maxAgeSec: number) {
  res.cookie(name, value, { httpOnly: true, secure: isProd, sameSite: 'lax', path: '/', maxAge: maxAgeSec * 1000 })
}

export function clearCookie(res: Response, name: string) {
  res.clearCookie(name, { httpOnly: true, secure: isProd, sameSite: 'lax', path: '/' })
}

export function hmac(data: string): string {
  return createHmac('sha256', config.SIGNING_SECRET).update(data).digest('base64url')
}

export function safeEqual(a: string, b: string): boolean {
  const x = Buffer.from(a), y = Buffer.from(b)
  return x.length === y.length && timingSafeEqual(x, y)
}

/** value.signature, for short-lived state cookies (OAuth). */
export function sign(value: object): string {
  const body = Buffer.from(JSON.stringify(value)).toString('base64url')
  return `${body}.${hmac(body)}`
}

export function unsign<T>(token: string | undefined): T | null {
  if (!token) return null
  const [body, sig] = token.split('.')
  if (!body || !sig || !safeEqual(sig, hmac(body))) return null
  try { return JSON.parse(Buffer.from(body, 'base64url').toString()) as T } catch { return null }
}
