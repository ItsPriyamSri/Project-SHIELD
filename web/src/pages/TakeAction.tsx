import { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Copy, Mail, ExternalLink, Check, FileWarning } from 'lucide-react'
import { api, ApiError, type Draft } from '../api'
import { useCtx } from '../lib/ctx'
import { fillNotice, identityComplete, loadIdentity, saveIdentity, type Identity } from '../lib/identity'
import { plural, shortUrl } from '../lib/format'
import { PageHeader } from '../components/Shell'
import { Button, Empty, ErrorNote, Field, LocalBadge, Skeleton, inputCls, useToast, cx } from '../components/ui'

const EMPTY: Identity = { name: '', address: '', email: '', phone: '', signature: '' }

/**
 * Take action: one notice per site or channel. Your legal identity is filled in here, in the browser,
 * from IndexedDB. Shield stores the notice with placeholders and never sends anything.
 */
export default function TakeAction() {
  const { w } = useCtx()
  const [params] = useSearchParams()
  const ids = (params.get('ids') ?? '').split(',').filter(Boolean)
  const drafts = useQuery({
    queryKey: ['drafts', ids.join(',')],
    queryFn: () => api<Draft[]>('/notices/draft', { method: 'POST', json: { match_ids: ids } }),
    enabled: ids.length > 0, staleTime: Infinity, retry: false,
  })
  const [identity, setIdentity] = useState<Identity | null>(null)
  const [idLoaded, setIdLoaded] = useState(false)
  useEffect(() => { loadIdentity().then((v) => { setIdentity(v); setIdLoaded(true) }).catch(() => setIdLoaded(true)) }, [])

  if (!ids.length) {
    return <><PageHeader title="Take action" /><div className="px-6"><Empty icon={FileWarning} title="No matches chosen" action={<Link to="/matches?status=confirmed" className="text-small font-medium text-accent-text hover:underline">Pick confirmed matches</Link>}>Choose one or more matches, then take action to draft notices.</Empty></div></>
  }

  return (
    <>
      <PageHeader title="Take action" sub={drafts.data ? `${plural(drafts.data.length, 'notice')} for ${plural(ids.length, 'copy', 'copies')} · one per ${w.mode === 'course' ? 'channel' : 'site'}` : undefined} />
      <div className="grid gap-8 px-6 py-6 xl:grid-cols-[minmax(0,1fr)_360px]">
        <div className="flex min-w-0 flex-col gap-6">
          {drafts.error instanceof ApiError && drafts.error.status === 409
            ? <Empty icon={Check} title="Already handled" action={<Link to="/cases" className="text-accent-text hover:underline">Go to cases</Link>}>These copies already have a notice on record, or were dismissed. Track them under Cases.</Empty>
            : drafts.isError ? <ErrorNote error={drafts.error} onRetry={() => drafts.refetch()} /> : null}
          {drafts.isPending ? <Skeleton className="h-96" /> : null}
          {drafts.data?.map((d, i) => <NoticeCard key={d.group} d={d} n={i + 1} of={drafts.data.length} identity={identity} />)}
        </div>
        <aside className="order-first xl:order-none">
          {idLoaded ? <IdentityForm initial={identity} onSave={setIdentity} /> : <Skeleton className="h-72" />}
        </aside>
      </div>
    </>
  )
}

function IdentityForm({ initial, onSave }: { initial: Identity | null; onSave: (v: Identity) => void }) {
  const [v, setV] = useState<Identity>(initial ?? EMPTY)
  const [saved, setSaved] = useState(Boolean(initial))
  const toast = useToast()
  const f = (k: keyof Identity) => ({ value: v[k], onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => { setV({ ...v, [k]: e.target.value }); setSaved(false) } })
  return (
    <form className="flex flex-col gap-3 rounded-card border border-line bg-surface p-4 xl:sticky xl:top-20" onSubmit={async (e) => {
      e.preventDefault()
      try { await saveIdentity(v); onSave(v); setSaved(true) } catch (x) { toast({ text: `Couldn’t save in this browser: ${(x as Error).message}`, tone: 'error' }) }
    }}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-semibold">Your details for the notice</h2>
        <LocalBadge />
      </div>
      <p className="text-cap text-fg-3">A notice must name the rights owner. These stay in this browser and are never sent to Shield’s server.</p>
      <Field label="Full legal name"><input required autoComplete="name" className={inputCls} {...f('name')} /></Field>
      <Field label="Postal address"><textarea required rows={2} autoComplete="street-address" className={cx(inputCls, 'h-auto py-1.5')} {...f('address')} /></Field>
      <Field label="Email"><input required type="email" autoComplete="email" className={inputCls} {...f('email')} /></Field>
      <Field label="Phone (optional)"><input type="tel" autoComplete="tel" className={inputCls} {...f('phone')} /></Field>
      <Field label="Signature" hint="Type your name; a typed name is an electronic signature."><input className={inputCls} {...f('signature')} /></Field>
      <Button type="submit" variant={saved ? 'secondary' : 'primary'}>{saved ? <><Check className="size-4" aria-hidden />Saved in this browser</> : 'Save details'}</Button>
    </form>
  )
}

function NoticeCard({ d, n, of, identity }: { d: Draft; n: number; of: number; identity: Identity | null }) {
  const qc = useQueryClient()
  const toast = useToast()
  const [routeId, setRouteId] = useState(d.routes[0]?.id ?? '')
  const [goodFaith, setGoodFaith] = useState(false)
  const [perjury, setPerjury] = useState(false)
  const [busy, setBusy] = useState(false)
  const [caseId, setCaseId] = useState<{ id: string; number: number } | null>(null)
  const route = d.routes.find((r) => r.id === routeId)
  const filled = fillNotice(d.notice_text, identity)
  const ready = identityComplete(identity)
  const subject = `DMCA takedown notice: ${d.group}`

  const copy = async () => { await navigator.clipboard.writeText(filled); toast({ text: 'Notice copied' }) }
  const markSent = async () => {
    setBusy(true)
    try {
      const c = await api<{ id: string; number: number }>('/cases', { method: 'POST', json: { match_ids: d.match_ids, route_id: routeId, notice_text: d.notice_text, attest_good_faith: true, attest_perjury: true } })
      setCaseId(c)
      void qc.invalidateQueries({ queryKey: ['matches'] })
      void qc.invalidateQueries({ queryKey: ['cases'] })
    } catch (e) { toast({ text: (e as Error).message, tone: 'error' }) } finally { setBusy(false) }
  }

  if (caseId) {
    return (
      <section className="flex items-center gap-3 rounded-card border border-ok/40 bg-ok-subtle/40 px-4 py-3 text-small">
        <Check className="size-4 text-ok-text" aria-hidden />
        <span>Recorded as case <Link to={`/cases/${caseId.id}`} className="font-mono text-accent-text hover:underline">SH-{String(caseId.number).padStart(4, '0')}</Link> for {d.group}. Shield checks daily whether it comes down.</span>
      </section>
    )
  }

  return (
    <section aria-labelledby={`n-${n}`} className="flex flex-col gap-4 rounded-card border border-line bg-surface p-5">
      <header className="flex flex-col gap-1">
        <span className="text-cap text-fg-3 num">Notice {n} of {of}</span>
        <h2 id={`n-${n}`} className="text-title font-semibold">{d.group}</h2>
        <ul className="flex flex-col gap-0.5 text-small text-fg-2">
          {d.urls.slice(0, 5).map((u) => <li key={u} className="truncate font-mono text-[12px]">{shortUrl(u)}</li>)}
          {d.urls.length > 5 ? <li className="text-fg-3">and {d.urls.length - 5} more</li> : null}
        </ul>
      </header>

      <fieldset className="flex flex-col gap-2">
        <legend className="mb-1 text-cap font-medium text-fg-2">Send it to</legend>
        {d.routes.map((r) => (
          <label key={r.id} className={cx('flex cursor-pointer items-start gap-2.5 rounded-ctl border px-3 py-2', routeId === r.id ? 'border-accent bg-accent-subtle/30' : 'border-line-2 hover:border-line-3')}>
            <input type="radio" name={`route-${n}`} checked={routeId === r.id} onChange={() => setRouteId(r.id)} className="mt-1 accent-[var(--color-accent)]" />
            <span className="flex flex-col gap-0.5">
              <span className="text-small font-medium">{r.label}</span>
              <span className="text-cap text-fg-3">{r.to ? <span className="font-mono">{r.kind === 'email' ? r.to : shortUrl(r.to)}</span> : 'No public contact found. Check the site’s contact or DMCA page.'} · {r.help}</span>
            </span>
          </label>
        ))}
      </fieldset>

      <div className="flex flex-col gap-2">
        <span className="text-cap font-medium text-fg-2">Notice</span>
        <pre className="max-h-80 overflow-auto whitespace-pre-wrap rounded-ctl border border-line bg-canvas p-3 font-mono text-[12px] leading-5 text-fg-2">{filled}</pre>
        {!ready ? <p className="text-cap text-review-text">Fill in your details to complete the notice.</p> : null}
        <div className="flex flex-wrap gap-2">
          <Button onClick={copy} disabled={!ready}><Copy className="size-4" aria-hidden />Copy notice</Button>
          {route?.kind === 'email' && route.to ? (
            <a aria-disabled={!ready} className={cx('inline-flex h-8 items-center gap-2 rounded-ctl border border-line-2 bg-elevated px-3 font-medium hover:bg-hover', !ready && 'pointer-events-none opacity-45')}
              href={`mailto:${route.to}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(filled)}`}><Mail className="size-4" aria-hidden />Open email</a>
          ) : null}
          {route?.kind === 'form' && route.to ? (
            <a className="inline-flex h-8 items-center gap-2 rounded-ctl border border-line-2 bg-elevated px-3 font-medium hover:bg-hover" href={route.to} target="_blank" rel="noopener noreferrer"><ExternalLink className="size-4" aria-hidden />Open form</a>
          ) : null}
        </div>
      </div>

      <div className="flex flex-col gap-2 border-t border-line pt-4 text-small">
        <label className="flex items-start gap-2.5"><input type="checkbox" checked={goodFaith} onChange={(e) => setGoodFaith(e.target.checked)} className="mt-0.5 size-4 accent-[var(--color-accent)]" />
          <span>I have a good-faith belief that this use is not authorised by the copyright owner, its agent, or the law.</span></label>
        <label className="flex items-start gap-2.5"><input type="checkbox" checked={perjury} onChange={(e) => setPerjury(e.target.checked)} className="mt-0.5 size-4 accent-[var(--color-accent)]" />
          <span>The information in this notice is accurate, and under penalty of perjury, I am the owner or authorised to act for the owner.</span></label>
        <div className="flex flex-wrap items-center gap-3 pt-2">
          <Button variant="primary" disabled={!goodFaith || !perjury || !ready || !routeId} loading={busy} onClick={markSent}>I sent it — start tracking</Button>
          <span className="text-cap text-fg-3">Shield never sends notices. Send it yourself, then record it here.</span>
        </div>
      </div>
    </section>
  )
}
