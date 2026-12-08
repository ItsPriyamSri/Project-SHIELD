import { existsSync } from 'node:fs'
import { resolve } from 'node:path'
import express from 'express'
import { config } from '../config.ts'
import { sql } from '../db.ts'
import { log, errInfo } from '../log.ts'
import { authRouter } from './auth.ts'
import { errorHandler, notFound, requireUser } from './core.ts'
import { csrf } from './csrf.ts'
import { loadSession } from './session.ts'
import { meRouter } from './routes/me.ts'
import { libraryRouter } from './routes/library.ts'
import { scansRouter } from './routes/scans.ts'
import { reviewRouter, publicFramesRouter } from './routes/review.ts'
import { casesRouter } from './routes/cases.ts'

export function createApp() {
  const app = express()
  app.disable('x-powered-by')
  app.set('trust proxy', config.TRUST_PROXY ? 1 : false) // one hop (Caddy) when set; req.ip keys the password limiter

  app.get('/healthz', async (_req, res) => {
    try {
      await Promise.race([sql`SELECT 1`, new Promise((_, rej) => setTimeout(() => rej(new Error('db timeout')), 2000).unref())])
      res.json({ ok: true })
    } catch (e) {
      log.warn('healthz failed', errInfo(e))
      res.status(503).json({ ok: false })
    }
  })

  const api = express.Router()
  api.use((_req, res, next) => { res.setHeader('cache-control', 'no-store'); next() })
  api.use(publicFramesRouter)
  // Upload PUT streams the raw body; everything else is JSON up to 100 kB.
  api.use(express.json({ limit: '100kb' }))
  api.use(loadSession)
  api.use(csrf)
  api.use(authRouter)
  api.use(requireUser)
  api.use(meRouter, libraryRouter, scansRouter, reviewRouter, casesRouter)
  api.use(() => { throw notFound() })
  app.use('/api', api)

  // Self-host: serve the built SPA from the same origin (ADR-0007).
  const webDist = resolve(import.meta.dirname, '../../../web/dist')
  if (config.SERVE_WEB && existsSync(webDist)) {
    // Security headers for the self-hosted SPA (the Vercel demo sets its own, stricter set in web/vercel.json).
    app.use((_req, res, next) => {
      res.setHeader('content-security-policy', "default-src 'self'; img-src 'self' data: blob:; media-src 'self' blob:; style-src 'self' 'unsafe-inline'; font-src 'self'; connect-src 'self'; frame-ancestors 'none'; base-uri 'self'; form-action 'self' https://accounts.google.com")
      res.setHeader('x-frame-options', 'DENY')
      res.setHeader('x-content-type-options', 'nosniff')
      res.setHeader('referrer-policy', 'strict-origin-when-cross-origin')
      next()
    })
    app.use(express.static(webDist, { index: false, maxAge: '1h' }))
    app.get('/{*path}', (_req, res) => res.sendFile(resolve(webDist, 'index.html')))
  }

  app.use(errorHandler)
  return app
}
