import { createHash, randomBytes, timingSafeEqual } from 'node:crypto'
import { Router } from 'express'
import { z } from 'zod'
import { config, googleEnabled, isProd } from '../config.ts'
import { sql } from '../db.ts'
import { log } from '../log.ts'
import { HttpError, parse, uid } from './core.ts'
import { readCookie, setCookie, clearCookie, sign, unsign } from './cookies.ts'
import { createSession, destroySession } from './session.ts'
import { importYouTubeChannel } from '../jobs/youtubeImport.ts'

const AUTH_URL = 'https://accounts.google.com/o/oauth2/v2/auth'
const TOKEN_URL = 'https://oauth2.googleapis.com/token'
const USERINFO_URL = 'https://openidconnect.googleapis.com/v1/userinfo'
const YT_SCOPE = 'https://www.googleapis.com/auth/youtube.readonly'

type OAuthState = { state: string; verifier: string; purpose: 'signin' | 'youtube'; uid?: string }

const redirectUri = () => `${config.PUBLIC_URL}/api/auth/google/callback`
const b64url = (b: Buffer) => b.toString('base64url')

function start(purpose: OAuthState['purpose'], scope: string, userId?: string) {
  if (!config.GOOGLE_CLIENT_ID) throw new HttpError(503, 'Google sign-in is not configured on this instance')
  const state = b64url(randomBytes(24))
  const verifier = b64url(randomBytes(32))
  const challenge = b64url(createHash('sha256').update(verifier).digest())
  const url = new URL(AUTH_URL)
  url.search = new URLSearchParams({
    client_id: config.GOOGLE_CLIENT_ID,
    redirect_uri: redirectUri(),
    response_type: 'code',
    scope,
    state,
    code_challenge: challenge,
    code_challenge_method: 'S256',
    prompt: purpose === 'youtube' ? 'consent' : 'select_account',
  }).toString()
  return { url: url.toString(), cookie: sign({ state, verifier, purpose, uid: userId } satisfies OAuthState) }
}

const TokenResponse = z.object({ access_token: z.string(), scope: z.string().optional() })
const UserInfo = z.object({ sub: z.string(), email: z.string().email(), email_verified: z.boolean(), name: z.string().optional() })

export const authRouter = Router()

authRouter.get('/auth/google', (_req, res) => {
  const { url, cookie } = start('signin', 'openid email profile')
  setCookie(res, 'oauth', cookie, 600)
  res.redirect(url)
})

authRouter.get('/auth/youtube', (req, res) => {
  const { url, cookie } = start('youtube', YT_SCOPE, uid(req))
  setCookie(res, 'oauth', cookie, 600)
  res.redirect(url)
})

authRouter.get('/auth/google/callback', async (req, res) => {
  const saved = unsign<OAuthState>(readCookie(req, 'oauth'))
  clearCookie(res, 'oauth')
  const q = parse(z.object({ code: z.string().optional(), state: z.string().optional(), error: z.string().optional() }), req.query)
  if (q.error) return res.redirect('/signin?error=cancelled')
  if (!saved || !q.code || q.state !== saved.state) throw new HttpError(400, 'Sign-in expired or was tampered with. Try again.')

  const tokenRes = await fetch(TOKEN_URL, {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      code: q.code,
      client_id: config.GOOGLE_CLIENT_ID ?? '',
      client_secret: config.GOOGLE_CLIENT_SECRET ?? '',
      redirect_uri: redirectUri(),
      grant_type: 'authorization_code',
      code_verifier: saved.verifier,
    }),
    signal: AbortSignal.timeout(10_000),
  })
  if (!tokenRes.ok) {
    log.warn('oauth token exchange failed', { status: tokenRes.status })
    throw new HttpError(502, 'Google sign-in failed. Try again.')
  }
  const token = parse(TokenResponse, await tokenRes.json())

  if (saved.purpose === 'youtube') {
    // Must still be the same signed-in user who started the connect flow.
    if (!saved.uid || saved.uid !== uid(req)) throw new HttpError(403, 'Session changed during connect')
    if (!token.scope?.includes(YT_SCOPE)) return res.redirect('/settings?youtube=denied')
    await importYouTubeChannel(saved.uid, token.access_token) // token used once, never stored
    return res.redirect('/library?youtube=connected')
  }

  const infoRes = await fetch(USERINFO_URL, { headers: { authorization: `Bearer ${token.access_token}` }, signal: AbortSignal.timeout(10_000) })
  const info = parse(UserInfo, await infoRes.json())
  if (!info.email_verified) throw new HttpError(403, 'Your Google email is not verified')
  // Self-hosted instance belongs to one person (ADR-0008): no open registration on the owner's keys and disk.
  const email = info.email.toLowerCase()
  if (email !== config.OWNER_EMAIL.toLowerCase()) {
    log.warn('google sign-in refused: not the owner email')
    throw new HttpError(403, 'This Shield instance belongs to someone else.')
  }
  // Keyed on email so a row made by password sign-in is linked, not duplicated (email is UNIQUE).
  const [user] = await sql<{ id: string }[]>`
    INSERT INTO users (email, name, google_sub) VALUES (${email}, ${info.name ?? ''}, ${info.sub})
    ON CONFLICT (email) DO UPDATE SET google_sub = EXCLUDED.google_sub, name = EXCLUDED.name
    WHERE users.google_sub IS NULL OR users.google_sub = EXCLUDED.google_sub
    RETURNING id`
  if (!user) throw new HttpError(403, 'This email is linked to a different Google account.')
  await createSession(res, user.id)
  res.redirect('/')
})

const devLoginAllowed = () =>
  config.AUTH_DEV_LOGIN && !isProd && ['localhost', '127.0.0.1', '[::1]'].includes(new URL(config.PUBLIC_URL).hostname)

authRouter.get('/auth/methods', (_req, res) => {
  res.json({ google: googleEnabled, password: Boolean(config.OWNER_PASSWORD), dev: devLoginAllowed() })
})

// Owner password (self-host, one person). Failures are counted per client IP so a stranger can't lock the
// owner out, with a global ceiling as a backstop against guesses spread over many IPs.
// ponytail: in-process counters; a shared store is only needed with several API replicas.
const WINDOW_MS = 15 * 60_000
const PER_IP = 10
const GLOBAL = 100
const failures = new Map<string, number[]>()
const digest = (s: string) => createHash('sha256').update(s).digest()
authRouter.post('/auth/password', async (req, res) => {
  if (!config.OWNER_PASSWORD) throw new HttpError(404, 'Not found')
  const now = Date.now()
  let total = 0
  for (const [k, ts] of failures) {
    const live = ts.filter((t) => t > now - WINDOW_MS)
    if (live.length) failures.set(k, live)
    else failures.delete(k)
    total += live.length
  }
  const ip = req.ip ?? 'unknown'
  if ((failures.get(ip)?.length ?? 0) >= PER_IP || total >= GLOBAL) {
    throw new HttpError(429, 'Too many wrong passwords. Wait 15 minutes and try again.')
  }
  const { password } = parse(z.object({ password: z.string().max(1024) }).strict(), req.body)
  if (!timingSafeEqual(digest(password), digest(config.OWNER_PASSWORD))) {
    failures.set(ip, [...(failures.get(ip) ?? []), now])
    log.warn('owner password sign-in failed', { ip, recentFromIp: failures.get(ip)!.length, recentTotal: total + 1 })
    throw new HttpError(401, 'Wrong password')
  }
  const email = config.OWNER_EMAIL.toLowerCase()
  const [user] = await sql<{ id: string }[]>`
    INSERT INTO users (email, name) VALUES (${email}, ${'Owner'})
    ON CONFLICT (email) DO UPDATE SET email = EXCLUDED.email RETURNING id`
  await createSession(res, user!.id)
  res.json({ ok: true })
})

// Test/dev only: refused at startup in production (config.ts) and here again.
authRouter.post('/auth/dev', async (req, res) => {
  // Anyone can claim any email here, so it only works on a local instance even if misconfigured.
  if (!devLoginAllowed()) throw new HttpError(404, 'Not found')
  const { email } = parse(z.object({ email: z.string().email() }).strict(), req.body)
  const [user] = await sql<{ id: string }[]>`
    INSERT INTO users (email, name) VALUES (${email.toLowerCase()}, ${email.split('@')[0]!})
    ON CONFLICT (email) DO UPDATE SET email = EXCLUDED.email RETURNING id`
  await createSession(res, user!.id)
  res.json({ ok: true })
})

authRouter.post('/auth/signout', async (req, res) => {
  await destroySession(req, res)
  res.json({ ok: true })
})
