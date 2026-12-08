import { createHash, randomBytes } from 'node:crypto'
import type { NextFunction, Request, Response } from 'express'
import { sql } from '../db.ts'
import { config } from '../config.ts'
import { readCookie, setCookie, clearCookie } from './cookies.ts'

const COOKIE = 'sid'
const hash = (t: string) => createHash('sha256').update(t).digest('hex')

export async function createSession(res: Response, userId: string) {
  const token = randomBytes(32).toString('base64url')
  const days = config.SESSION_DAYS
  await sql`INSERT INTO sessions (id, user_id, expires_at) VALUES (${hash(token)}, ${userId}, now() + ${days + ' days'}::interval)`
  setCookie(res, COOKIE, token, days * 86400)
}

export async function destroySession(req: Request, res: Response) {
  const token = readCookie(req, COOKIE)
  if (token) await sql`DELETE FROM sessions WHERE id = ${hash(token)}`
  clearCookie(res, COOKIE)
}

/** Loads req.user from the session cookie. Does not require a session; requireUser does. */
export async function loadSession(req: Request, _res: Response, next: NextFunction) {
  const token = readCookie(req, COOKIE)
  if (token) {
    const [row] = await sql<{ id: string; email: string }[]>`
      SELECT u.id, u.email FROM sessions s JOIN users u ON u.id = s.user_id
      WHERE s.id = ${hash(token)} AND s.expires_at > now()`
    if (row) (req as Request & { user?: typeof row }).user = row
  }
  next()
}
