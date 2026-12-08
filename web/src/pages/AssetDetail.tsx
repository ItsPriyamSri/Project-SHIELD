import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { useQueryClient } from '@tanstack/react-query'
import { ArrowLeft, Plus, X, Check, Trash2 } from 'lucide-react'
import { api, frameSrc, useAsset, useMatches, useTerms, type Term } from '../api'
import { useCtx } from '../lib/ctx'
import { ago, bytes, host, timecode } from '../lib/format'
import { verdict } from '../lib/words'
import { PageHeader, Dialog, ScanButton } from '../components/Shell'
import { Button, Empty, ErrorNote, EvidenceMeter, FingerprintChip, PlatformIcon, Skeleton, StatusPill, SuggestedTag, inputCls, useToast, cx } from '../components/ui'
import { useStartScan } from '../api'

export default function AssetDetail() {
  const { id = '' } = useParams()
  const { w } = useCtx()
  const q = useAsset(id)
  const matches = useMatches({ asset_id: id })
  const qc = useQueryClient()
  const toast = useToast()
  const navigate = useNavigate()
  const scan = useStartScan()
  const [confirmDelete, setConfirmDelete] = useState(false)
  const a = q.data

  if (q.isError) return <><PageHeader title="Library" /><div className="p-6"><ErrorNote error={q.error} onRetry={() => q.refetch()} /></div></>
  if (!a) return <><PageHeader title="…" /><div className="flex flex-col gap-3 p-6"><Skeleton className="h-24" /><Skeleton className="h-40" /></div></>

  const retry = async () => {
    try { await api(`/assets/${a.id}/refingerprint`, { method: 'POST' }); void qc.invalidateQueries({ queryKey: ['asset', id] }) } catch (e) { toast({ text: (e as Error).message, tone: 'error' }) }
  }
  const pct = a.fp_chunks ? Math.round((a.fp_chunks_done / a.fp_chunks) * 100) : 0

  return (
    <>
      <PageHeader title={<span className="flex items-center gap-2.5"><Link to="/library" aria-label="Back to library" className="text-fg-3 hover:text-fg"><ArrowLeft className="size-4" /></Link><FingerprintChip hash={a.fp_hash} size="lg" />{a.title}</span>}
        sub={[a.kind === 'video' && a.duration_s ? timecode(a.duration_s * 1000) : null, bytes(a.size_bytes), `added ${ago(a.created_at)}`, a.ownership === 'verified' ? 'ownership verified' : null].filter(Boolean).join(' · ')}>
        {a.fp_status === 'ready' ? <Button loading={scan.isPending} onClick={() => scan.mutate([a.id], { onSuccess: () => toast({ text: `Scanning ${a.title}` }), onError: (e) => toast({ text: e.message, tone: 'error' }) })}>Scan this {w.asset}</Button> : <ScanButton />}
        <Button variant="ghost" aria-label="Delete" onClick={() => setConfirmDelete(true)}><Trash2 className="size-4" /></Button>
      </PageHeader>
      <div className="grid gap-8 px-6 py-6 xl:grid-cols-[minmax(0,1fr)_340px]">
        <div className="flex min-w-0 flex-col gap-8">
          <section aria-label="Fingerprint" className="flex flex-col gap-3">
            <h2 className="text-small font-medium text-fg-2">Fingerprint</h2>
            {a.fp_status === 'failed' ? (
              <div className="flex flex-wrap items-center gap-3 rounded-card border border-live/30 bg-live-subtle/40 px-4 py-3 text-small">
                <span className="text-live-text">Couldn’t read this file{a.fp_error ? `: ${a.fp_error}` : ''}.</span>
                <Button size="sm" onClick={retry}>Try again</Button>
              </div>
            ) : a.fp_status !== 'ready' ? (
              <div className="flex flex-col gap-2" role="status">
                <div className="h-1.5 w-full max-w-md overflow-hidden rounded-full bg-hover"><div className="h-full bg-accent transition-[width] duration-300" style={{ width: `${Math.max(pct, 3)}%` }} /></div>
                <span className="text-small text-fg-3 num">{a.fp_status === 'pending' ? 'Queued' : `Fingerprinting · ${pct}%`}</span>
              </div>
            ) : (
              <>
                <p className="text-small text-fg-3 num">{a.frame_count} frames fingerprinted{a.kind === 'video' ? ', one per second' : ''}. Copies are compared against these.</p>
                <ul className="grid grid-cols-[repeat(auto-fill,minmax(120px,1fr))] gap-1.5">
                  {a.preview.map((src, i) => (
                    <li key={src} className="overflow-hidden rounded-[4px] bg-surface"><img src={frameSrc(src)} alt={`Frame ${i + 1}`} loading="lazy" className="aspect-video w-full object-cover" /></li>
                  ))}
                </ul>
              </>
            )}
          </section>

          <section aria-label="Matches for this item" className="flex flex-col gap-3">
            <h2 className="flex items-baseline gap-2 text-small font-medium text-fg-2">Where it showed up <span className="num text-fg-3">{matches.data?.length ?? ''}</span></h2>
            {matches.isError ? <ErrorNote error={matches.error} /> : null}
            {matches.data && !matches.data.length ? (
              <Empty title="No copies found yet">{a.last_scan_at ? `Last scanned ${ago(a.last_scan_at)}.` : a.fp_status === 'ready' ? 'Not scanned yet. Scan it to look for copies.' : 'Run a scan once the fingerprint is ready.'}</Empty>
            ) : null}
            <ul className="flex flex-col divide-y divide-line rounded-card border border-line">
              {(matches.data ?? []).map((m) => (
                <li key={m.id}>
                  <Link to={`/matches?open=${m.id}`} className="row flex items-center gap-3 px-3 text-small hover:bg-hover">
                    <PlatformIcon platform={m.platform} className="size-3.5" />
                    <span className="w-44 truncate text-fg-2">{host(m.url)}</span>
                    <span className="flex-1 truncate">{verdict(m)}</span>
                    <EvidenceMeter level={m.evidence} />
                    <StatusPill status={m.status} />
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        </div>
        <aside className="flex flex-col gap-6">
          <Terms assetId={a.id} />
        </aside>
      </div>
      {confirmDelete ? (
        <Dialog onClose={() => setConfirmDelete(false)} label="Delete item" className="w-[min(440px,calc(100vw-32px))]">
          <div className="flex flex-col gap-4 p-6">
            <h2 className="text-title font-semibold">Delete “{a.title}”?</h2>
            <p className="text-small text-fg-2">This deletes the original file, its fingerprint and its matches. Sent notices stay in Cases. This can’t be undone.</p>
            <div className="flex justify-end gap-2">
              <Button variant="ghost" onClick={() => setConfirmDelete(false)}>Cancel</Button>
              <Button variant="danger" onClick={async () => {
                try { await api(`/assets/${a.id}`, { method: 'DELETE' }); void qc.invalidateQueries({ queryKey: ['assets'] }); navigate('/library') } catch (e) { toast({ text: (e as Error).message, tone: 'error' }) }
              }}>Delete</Button>
            </div>
          </div>
        </Dialog>
      ) : null}
    </>
  )
}

/** Search words: what Shield types into search engines. Suggested ones need approval before use. */
function Terms({ assetId }: { assetId: string }) {
  const { w } = useCtx()
  const q = useTerms({ asset_id: assetId })
  const qc = useQueryClient()
  const toast = useToast()
  const [term, setTerm] = useState('')
  const refresh = () => qc.invalidateQueries({ queryKey: ['terms'] })
  const run = (p: Promise<unknown>) => p.then(refresh).catch((e: Error) => toast({ text: e.message, tone: 'error' }))
  const pending = (q.data ?? []).filter((t) => !t.approved)
  const active = (q.data ?? []).filter((t) => t.approved)

  return (
    <section aria-labelledby="terms-h" className="flex flex-col gap-3">
      <div className="flex flex-col gap-1">
        <h2 id="terms-h" className="text-small font-medium text-fg-2">Search words</h2>
        <p className="text-cap text-fg-3">The title is always searched. Add other names people use for this {w.asset}.</p>
      </div>
      <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); if (term.trim().length < 2) return; void run(api('/terms', { method: 'POST', json: { asset_id: assetId, term } })); setTerm('') }}>
        <input aria-label="Add search word" value={term} onChange={(e) => setTerm(e.target.value)} placeholder="e.g. short title, translated name" className={cx(inputCls, 'flex-1')} />
        <Button type="submit" aria-label="Add"><Plus className="size-4" /></Button>
      </form>
      {q.isPending ? <Skeleton className="h-16" /> : null}
      {active.length ? <ul className="flex flex-wrap gap-1.5">{active.map((t) => <Chip key={t.id} t={t} onRemove={() => run(api(`/terms/${t.id}`, { method: 'DELETE' }))} />)}</ul> : null}
      {pending.length ? (
        <div className="flex flex-col gap-2 border-t border-line pt-3">
          <span className="flex items-center gap-2 text-cap text-fg-3"><SuggestedTag /> Not used until you approve</span>
          <ul className="flex flex-col gap-1">
            {pending.map((t) => (
              <li key={t.id} className="flex items-center gap-2 text-small">
                <span className="flex-1 truncate text-fg-2">{t.term}</span>
                <Button size="sm" variant="ghost" aria-label={`Approve ${t.term}`} onClick={() => run(api(`/terms/${t.id}`, { method: 'PATCH', json: { approved: true } }))}><Check className="size-3.5" /></Button>
                <Button size="sm" variant="ghost" aria-label={`Reject ${t.term}`} onClick={() => run(api(`/terms/${t.id}`, { method: 'DELETE' }))}><X className="size-3.5" /></Button>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </section>
  )
}

function Chip({ t, onRemove }: { t: Term; onRemove: () => void }) {
  return (
    <li className="inline-flex items-center gap-1 rounded-full border border-line-2 bg-surface py-0.5 pl-2.5 pr-1 text-small">
      {t.term}
      <button onClick={onRemove} aria-label={`Remove ${t.term}`} className="rounded-full p-0.5 text-fg-3 hover:bg-hover hover:text-fg"><X className="size-3" /></button>
    </li>
  )
}
