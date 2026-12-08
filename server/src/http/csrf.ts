import type { NextFunction, Request, Response } from 'express'
import { config } from '../config.ts'
import { HttpError } from './core.ts'

const SAFE = new Set(['GET', 'HEAD', 'OPTIONS'])
const allowed = new URL(config.PUBLIC_URL).origin

/**
 * CSRF: SameSite=Lax cookies plus an Origin check on every state-changing request.
 * Browsers always send Origin on cross-site POST/PUT/PATCH/DELETE, so a missing or foreign Origin is refused.
 * Behind the Vercel rewrite the browser origin is the Vercel domain, which is PUBLIC_URL.
 */
export function csrf(req: Request, _res: Response, next: NextFunction) {
  if (SAFE.has(req.method)) return next()
  const origin = req.headers.origin
  if (origin !== allowed) return next(new HttpError(403, 'Cross-site request refused'))
  next()
}
