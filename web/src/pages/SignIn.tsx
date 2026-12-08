import { useState, type FormEvent } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { api } from '../api'
import { Button, Field, inputCls, FingerprintChip } from '../components/ui'

/** Shows only the sign-in methods this instance has configured: owner password (self-host), Google, dev email login. */
export function SignIn() {
  const qc = useQueryClient()
  const methods = useQuery({ queryKey: ['auth-methods'], queryFn: () => api<{ google: boolean; password: boolean; dev: boolean }>('/auth/methods') }).data
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [err, setErr] = useState<string | null>(null)
  const submit = (path: string, json: unknown) => async (e: FormEvent) => {
    e.preventDefault()
    setErr(null)
    try { await api(path, { method: 'POST', json }); await qc.invalidateQueries(); location.assign('/') } catch (x) { setErr((x as Error).message) }
  }
  const params = new URLSearchParams(location.search)
  const cancelled = params.get('error') === 'cancelled'

  return (
    <div className="grid min-h-dvh lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
      <section className="flex flex-col justify-between gap-12 p-8 lg:p-14">
        <div className="flex items-center gap-2.5">
          <FingerprintChip hash="e3a1c47d" size="lg" />
          <span className="text-heading font-semibold">Shield</span>
        </div>
        <div className="flex max-w-[30rem] flex-col gap-6">
          <h1 className="text-[34px] leading-[40px] font-semibold tracking-[-0.02em]">Find the copies. Prove they’re yours. Send the notice.</h1>
          <p className="text-fg-2 max-w-[52ch]">Shield searches the web, Telegram and YouTube for your videos and photos, checks each copy frame by frame against your originals, and drafts the takedown notice for you to send.</p>
          <div className="flex flex-col gap-3">
            {cancelled ? <p role="alert" className="text-small text-review-text">Sign-in was cancelled. Try again when you’re ready.</p> : null}
            {methods?.password ? (
              <form className="flex flex-col gap-3" onSubmit={submit('/auth/password', { password })}>
                <Field label="Owner password" hint="Set as OWNER_PASSWORD in this instance's .env.">
                  <input type="password" required value={password} onChange={(e) => setPassword(e.target.value)} className={inputCls} autoComplete="current-password" />
                </Field>
                <Button type="submit" className="w-fit">Sign in</Button>
              </form>
            ) : null}
            {methods?.google ? (
              <a href="/api/auth/google" className="inline-flex h-10 w-fit items-center gap-2.5 rounded-ctl bg-fg px-4 font-medium text-canvas hover:bg-white">
                <svg viewBox="0 0 24 24" className="size-4" aria-hidden><path fill="#4285F4" d="M23.5 12.3c0-.8-.1-1.6-.2-2.3H12v4.4h6.5a5.6 5.6 0 0 1-2.4 3.6v3h3.9c2.3-2.1 3.5-5.2 3.5-8.7z"/><path fill="#34A853" d="M12 24c3.2 0 6-1.1 8-2.9l-3.9-3c-1.1.7-2.5 1.2-4.1 1.2-3.1 0-5.8-2.1-6.7-5H1.3v3.1A12 12 0 0 0 12 24z"/><path fill="#FBBC05" d="M5.3 14.3a7.2 7.2 0 0 1 0-4.6V6.6H1.3a12 12 0 0 0 0 10.8l4-3.1z"/><path fill="#EA4335" d="M12 4.8c1.8 0 3.3.6 4.6 1.8l3.4-3.4A12 12 0 0 0 1.3 6.6l4 3.1c.9-2.8 3.6-4.9 6.7-4.9z"/></svg>
                Continue with Google
              </a>
            ) : null}
            {err ? <p role="alert" className="text-small text-live-text">{err}</p> : null}
            {methods && !methods.google && !methods.password && !methods.dev ? <p role="alert" className="text-small text-review-text">No sign-in method is configured. Set OWNER_PASSWORD in .env and restart.</p> : null}
            <p className="text-cap text-fg-3">{methods?.google ? 'Google shares your name and email only. ' : ''}Notices are never sent without you.</p>
          </div>
          {methods?.dev ? (
            <form className="flex flex-col gap-3 border-t border-line pt-6" onSubmit={submit('/auth/dev', { email })}>
              <Field label="Local development sign-in" hint="Development only (AUTH_DEV_LOGIN=1).">
                <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" className={inputCls} autoComplete="email" />
              </Field>
              <Button type="submit" className="w-fit">Sign in locally</Button>
            </form>
          ) : null}
        </div>
        <p className="text-cap text-fg-3">Open source and self-hosted: your catalog never leaves your machine.</p>
      </section>
      <SignInProof />
    </div>
  )
}

/** The right half demonstrates the mechanism: a copy lined up against an original on one timeline. Synthetic illustration. */
function SignInProof() {
  const ticks = Array.from({ length: 48 }, (_, i) => i)
  const matched = (i: number) => i >= 14 && i <= 37 && i !== 22 && i !== 23
  return (
    <section aria-hidden className="relative hidden overflow-hidden border-l border-line bg-surface lg:flex lg:flex-col lg:justify-center lg:gap-10 lg:p-14">
      <div className="flex flex-col gap-3">
        <span className="text-cap text-fg-3">Your film</span>
        <div className="flex gap-[3px]">{ticks.map((i) => <span key={i} className="h-16 flex-1 rounded-[2px]" style={{ background: `hsl(${(i * 37) % 360} 30% ${matched(i) ? 46 : 22}%)` }} />)}</div>
      </div>
      <svg viewBox="0 0 480 64" preserveAspectRatio="none" className="-my-8 h-16 w-full">
        {ticks.filter(matched).map((i) => {
          const x = (i + 0.5) * 10
          return <line key={i} x1={x} y1="0" x2={x - 140 + (i > 23 ? 20 : 0)} y2="64" stroke="#48484f" strokeWidth="1" vectorEffect="non-scaling-stroke" />
        })}
      </svg>
      <div className="flex flex-col gap-3">
        <div className="flex gap-[3px]">
          {ticks.map((i) => {
            const src = i + 14 - (i > 9 ? 2 : 0)
            const shown = i < 22
            return <span key={i} className="h-16 flex-1 rounded-[2px]" style={{ background: shown ? `hsl(${(src * 37) % 360} 22% 40%)` : 'var(--color-hover)', filter: 'saturate(.7) contrast(.9)' }} />
          })}
        </div>
        <span className="text-cap text-fg-3">Copy on a Telegram channel: cropped, re-encoded, new intro</span>
      </div>
      <p className="max-w-[40ch] text-heading text-fg">Same video: <span className="num">3 min 52 s</span> matched in order.</p>
      <span className="absolute bottom-4 right-5 text-[11px] text-fg-4">Illustration</span>
    </section>
  )
}
