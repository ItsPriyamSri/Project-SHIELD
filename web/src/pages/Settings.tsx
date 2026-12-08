import { useEffect, useState, type ReactNode } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { Trash2, CirclePlay } from 'lucide-react'
import type { WorkspaceMode } from '@shield/shared'
import { api, useAllowlist, useUpdateMe } from '../api'
import { useCtx } from '../lib/ctx'
import { clearIdentity, loadIdentity, saveIdentity, type Identity } from '../lib/identity'
import { PageHeader, Dialog } from '../components/Shell'
import { Button, ErrorNote, Field, LocalBadge, Segmented, Skeleton, Toggle, inputCls, singleKeysOn, useToast, cx } from '../components/ui'

function Row({ label, hint, children }: { label: string; hint?: ReactNode; children: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-8 gap-y-2 border-b border-line py-4 last:border-0">
      <div className="flex max-w-[56ch] flex-col gap-0.5"><span className="font-medium">{label}</span>{hint ? <span className="text-small text-fg-3">{hint}</span> : null}</div>
      {children}
    </div>
  )
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section aria-label={title} className="flex flex-col">
      <h2 className="border-b border-line pb-2 text-small font-medium text-fg-2">{title}</h2>
      {children}
    </section>
  )
}

export default function Settings() {
  const { me, w } = useCtx()
  const update = useUpdateMe()
  const toast = useToast()
  const set = (v: Parameters<typeof update.mutate>[0]) => update.mutate(v, { onError: (e) => toast({ text: e.message, tone: 'error' }) })
  const [deleting, setDeleting] = useState(false)

  return (
    <>
      <PageHeader title="Settings" sub={`${me.name || me.email} · ${me.instance.selfHosted ? 'self-hosted' : 'hosted'}`} />
      <div className="mx-auto flex w-full max-w-[880px] flex-col gap-10 px-6 py-6">
        <Section title="Workspace">
          <Row label="What you’re protecting" hint="Changes the home screen and the words Shield uses. Your data stays the same.">
            <Segmented<WorkspaceMode> label="Workspace mode" value={me.workspace_mode ?? 'creator'} onChange={(v) => set({ workspace_mode: v })}
              options={[{ value: 'creator', label: 'Videos & photos' }, { value: 'course', label: 'Courses' }, { value: 'catalog', label: 'Catalog' }]} />
          </Row>
          <Row label="View" hint="Guided explains each step in plain words. Pro shows evidence levels, scores and shortcuts.">
            <Segmented label="Experience" value={me.experience} onChange={(v) => set({ experience: v })} options={[{ value: 'guided', label: 'Guided' }, { value: 'pro', label: 'Pro' }]} />
          </Row>
          <SingleKeysRow />
          <Row label="Density">
            <Segmented label="Density" value={me.density} onChange={(v) => set({ density: v })} options={[{ value: 'comfortable', label: 'Comfortable' }, { value: 'compact', label: 'Compact' }]} />
          </Row>
        </Section>

        <Section title="Scanning">
          <Row label="Automatic scans" hint="Scans every fingerprinted item on a schedule. Sent notices are checked daily either way.">
            <Segmented label="Scan frequency" value={me.scan_frequency} onChange={(v) => set({ scan_frequency: v })} options={[{ value: 'off', label: 'Off' }, { value: 'daily', label: 'Daily' }, { value: 'weekly', label: 'Weekly' }]} />
          </Row>
          <Row label="Search by picture (Google Lens)" hint={me.instance.sources.lens
            ? 'Sends one still frame per item to Google through SerpApi, via a link that expires in an hour. Originals and fingerprints never leave Shield.'
            : 'Not available: this instance has no SerpApi key.'}>
            <Toggle label="Search by picture" checked={me.lens_enabled && Boolean(me.instance.sources.lens)} disabled={!me.instance.sources.lens} onChange={(v) => set({ lens_enabled: v })} />
          </Row>
          <Row label="AI helper" hint={me.instance.llmConfigured
            ? 'Suggests extra search words and summarises page context. Only text is sent, never media. Its output is marked Suggested.'
            : 'Not available: this instance has no AI key configured.'}>
            <Toggle label="AI helper" checked={me.llm_enabled && me.instance.llmConfigured} disabled={!me.instance.llmConfigured} onChange={(v) => set({ llm_enabled: v })} />
          </Row>
          <Row label="YouTube channel" hint={me.youtube_channel ? `Connected: ${me.youtube_channel.title}. Your uploads’ thumbnails are in the library, marked verified.` : 'Import your uploads’ thumbnails as verified items. Read-only access, used once.'}>
            {me.instance.sources.youtube ? <a href="/api/auth/youtube" className="inline-flex h-8 items-center gap-2 rounded-ctl border border-line-2 bg-elevated px-3 font-medium hover:bg-hover"><CirclePlay className="size-4" aria-hidden />{me.youtube_channel ? 'Import again' : 'Connect'}</a> : <span className="text-small text-fg-3">Not configured</span>}
          </Row>
        </Section>

        <IdentitySection />
        <AllowSection allowWord={w.pro ? 'Allowlist' : 'Ignored sites'} />

        <Section title="Account">
          <Row label="Sign out">
            <Button onClick={async () => { await clearIdentity().catch(() => {}); await api('/auth/signout', { method: 'POST' }).catch(() => {}); location.assign('/') }}>Sign out</Button>
          </Row>
          <Row label="Delete account" hint="Deletes your originals, fingerprints, matches and cases from this instance. Can’t be undone.">
            <Button variant="danger" onClick={() => setDeleting(true)}>Delete account</Button>
          </Row>
        </Section>
      </div>
      {deleting ? <DeleteAccount email={me.email} onClose={() => setDeleting(false)} /> : null}
    </>
  )
}

function SingleKeysRow() {
  const [on, setOn] = useState(singleKeysOn)
  return (
    <Row label="Single-key shortcuts" hint="J/K to move, C to confirm, D to dismiss and similar. Turn off if you use speech input or press keys by accident. ⌘K still works.">
      <Toggle label="Single-key shortcuts" checked={on} onChange={(v) => { localStorage.setItem('shield.singleKeys', v ? 'on' : 'off'); setOn(v) }} />
    </Row>
  )
}

function IdentitySection() {
  const toast = useToast()
  const [v, setV] = useState<Identity | null>(null)
  useEffect(() => { loadIdentity().then((x) => setV(x ?? { name: '', address: '', email: '', phone: '', signature: '' })).catch(() => setV({ name: '', address: '', email: '', phone: '', signature: '' })) }, [])
  if (!v) return <Skeleton className="h-40" />
  const f = (k: keyof Identity) => ({ value: v[k], onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setV({ ...v, [k]: e.target.value }) })
  return (
    <Section title="Notice details">
      <form className="flex flex-col gap-3 py-4" onSubmit={async (e) => { e.preventDefault(); try { await saveIdentity(v); toast({ text: 'Saved in this browser' }) } catch (x) { toast({ text: (x as Error).message, tone: 'error' }) } }}>
        <div className="flex flex-wrap items-center gap-2 text-small text-fg-3"><LocalBadge /> Never sent to Shield’s server. Other browsers won’t have it.</div>
        <div className="grid gap-3 md:grid-cols-2">
          <Field label="Full legal name"><input autoComplete="name" className={inputCls} {...f('name')} /></Field>
          <Field label="Email"><input type="email" autoComplete="email" className={inputCls} {...f('email')} /></Field>
          <Field label="Postal address"><textarea rows={2} autoComplete="street-address" className={cx(inputCls, 'h-auto py-1.5')} {...f('address')} /></Field>
          <Field label="Phone (optional)"><input type="tel" autoComplete="tel" className={inputCls} {...f('phone')} /></Field>
          <Field label="Signature"><input className={inputCls} {...f('signature')} /></Field>
        </div>
        <Button type="submit" className="w-fit">Save details</Button>
      </form>
    </Section>
  )
}

function AllowSection({ allowWord }: { allowWord: string }) {
  const q = useAllowlist()
  const qc = useQueryClient()
  const toast = useToast()
  const [value, setValue] = useState('')
  const refresh = () => { void qc.invalidateQueries({ queryKey: ['allowlist'] }); void qc.invalidateQueries({ queryKey: ['matches'] }) }
  return (
    <Section title={allowWord}>
      <p className="pt-3 text-small text-fg-3">Sites and channels that may use your work: your own pages, licensees, partners. Shield skips them in scans.</p>
      <form className="flex gap-2 py-3" onSubmit={async (e) => {
        e.preventDefault()
        const v = value.trim()
        const kind = /^(https?:\/\/)?t\.me\//.test(v) ? 'channel' : v.includes('/') ? 'url' : 'domain'
        try { await api('/allowlist', { method: 'POST', json: { kind, value: v.replace(/^https?:\/\//, kind === 'domain' ? '' : 'https://') } }); setValue(''); refresh() } catch (x) { toast({ text: (x as Error).message, tone: 'error' }) }
      }}>
        <input aria-label="Site, channel or page to ignore" required value={value} onChange={(e) => setValue(e.target.value)} placeholder="example.com or t.me/yourchannel" className={cx(inputCls, 'flex-1')} />
        <Button type="submit">Add</Button>
      </form>
      {q.isError ? <ErrorNote error={q.error} /> : null}
      <ul className="flex flex-col divide-y divide-line">
        {(q.data ?? []).map((a) => (
          <li key={a.id} className="row flex items-center gap-3 text-small">
            <span className="w-16 text-cap text-fg-3">{a.kind}</span>
            <span className="flex-1 truncate font-mono text-[12px]">{a.value}</span>
            {a.reason ? <span className="hidden truncate text-fg-3 md:block">{a.reason}</span> : null}
            <Button size="sm" variant="ghost" aria-label={`Remove ${a.value}`} onClick={async () => { try { await api(`/allowlist/${a.id}`, { method: 'DELETE' }); refresh() } catch (x) { toast({ text: (x as Error).message, tone: 'error' }) } }}><Trash2 className="size-3.5" /></Button>
          </li>
        ))}
      </ul>
    </Section>
  )
}

function DeleteAccount({ email, onClose }: { email: string; onClose: () => void }) {
  const [typed, setTyped] = useState('')
  const [err, setErr] = useState<unknown>(null)
  return (
    <Dialog onClose={onClose} label="Delete account" className="w-[min(460px,calc(100vw-32px))]">
      <form className="flex flex-col gap-4 p-6" onSubmit={async (e) => {
        e.preventDefault()
        try { await api('/me', { method: 'DELETE' }); await clearIdentity().catch(() => {}); location.assign('/') } catch (x) { setErr(x) }
      }}>
        <h2 className="text-title font-semibold">Delete your account?</h2>
        <p className="text-small text-fg-2">Everything you uploaded and every match and case is deleted from this instance. Notices you already sent are not withdrawn. This can’t be undone.</p>
        <Field label={`Type ${email} to confirm`}><input value={typed} onChange={(e) => setTyped(e.target.value)} className={inputCls} autoComplete="off" /></Field>
        {err ? <ErrorNote error={err} /> : null}
        <div className="flex justify-end gap-2"><Button type="button" variant="ghost" onClick={onClose}>Cancel</Button><Button type="submit" variant="danger" disabled={typed !== email}>Delete everything</Button></div>
      </form>
    </Dialog>
  )
}
