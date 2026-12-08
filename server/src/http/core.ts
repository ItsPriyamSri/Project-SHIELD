import type { NextFunction, Request, Response } from 'express'
import type { ZodType } from 'zod'
import { log, errInfo } from '../log.ts'

export class HttpError extends Error {
  status: number
  constructor(status: number, message: string) {
    super(message)
    this.status = status
  }
}

export const notFound = () => new HttpError(404, 'Not found')

/** Parse untrusted input with a zod schema; 400 with field paths on failure. */
export function parse<T>(schema: ZodType<T>, input: unknown): T {
  const r = schema.safeParse(input)
  if (!r.success) {
    const detail = r.error.issues.map((i) => `${i.path.join('.') || 'body'}: ${i.message}`).join('; ')
    throw new HttpError(400, detail)
  }
  return r.data
}

export type Authed = Request & { user: { id: string; email: string } }

export function requireUser(req: Request, _res: Response, next: NextFunction) {
  if (!(req as Partial<Authed>).user) return next(new HttpError(401, 'Sign in required'))
  next()
}

/** The signed-in user's id. Every user-data query must filter by this. */
export function uid(req: Request): string {
  const u = (req as Partial<Authed>).user
  if (!u) throw new HttpError(401, 'Sign in required')
  return u.id
}

export function errorHandler(err: unknown, req: Request, res: Response, _next: NextFunction) {
  if (err instanceof HttpError) return res.status(err.status).json({ error: err.message })
  if (err && typeof err === 'object' && 'type' in err && err.type === 'entity.too.large') {
    return res.status(413).json({ error: 'Request body too large' })
  }
  if (err instanceof SyntaxError) return res.status(400).json({ error: 'Malformed JSON' })
  log.error('unhandled request error', { method: req.method, path: req.path, ...errInfo(err) })
  res.status(500).json({ error: 'Something went wrong on our side. Try again.' })
}
