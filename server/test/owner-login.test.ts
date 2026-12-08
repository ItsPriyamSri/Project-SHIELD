import { describe, expect, it } from 'vitest'
import request from 'supertest'
import { createApp } from '../src/http/app.ts'

const ORIGIN = 'http://localhost:5173'
const app = createApp()

describe('owner password sign-in', () => {
  it('lists the configured methods', async () => {
    const r = await request(app).get('/api/auth/methods').expect(200)
    expect(r.body).toEqual({ google: false, password: true, dev: true })
  })

  it('signs in with the right password and gets a session', async () => {
    const agent = request.agent(app)
    await agent.post('/api/auth/password').set('origin', ORIGIN).send({ password: 'correct horse battery' }).expect(200)
    const me = await agent.get('/api/me').expect(200)
    expect(me.body.email).toBe('owner@localhost')
  })

  it('refuses a cross-origin attempt (CSRF)', async () => {
    await request(app).post('/api/auth/password').set('origin', 'https://evil.example').send({ password: 'correct horse battery' }).expect(403)
  })

  it('locks out an IP after 10 wrong passwords without locking out the owner elsewhere', async () => {
    const from = (ip: string) => request(app).post('/api/auth/password').set('origin', ORIGIN).set('x-forwarded-for', ip)
    for (let i = 0; i < 10; i++) await from('203.0.113.9').send({ password: `wrong-${i}` }).expect(401)
    await from('203.0.113.9').send({ password: 'correct horse battery' }).expect(429)
    await from('198.51.100.7').send({ password: 'correct horse battery' }).expect(200)
  })
})

describe('config from a copied .env.example', () => {
  it('treats empty values as unset instead of failing validation', async () => {
    const { execFileSync } = await import('node:child_process')
    const out = execFileSync(process.execPath, ['-e', "import('./src/config.ts').then((m) => console.log(JSON.stringify({ llm: m.config.LLM_BASE_URL ?? null, owner: Boolean(m.config.OWNER_PASSWORD) })))"], {
      cwd: new URL('..', import.meta.url),
      env: { PATH: process.env.PATH, NODE_ENV: 'production', SIGNING_SECRET: 'x'.repeat(32), LLM_BASE_URL: '', GOOGLE_CLIENT_ID: '', OWNER_PASSWORD: 'a-long-owner-password' },
    }).toString()
    expect(JSON.parse(out)).toEqual({ llm: null, owner: true })
  })
})
