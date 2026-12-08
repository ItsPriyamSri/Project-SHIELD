import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router'
import { useQueryClient } from '@tanstack/react-query'
import { ArrowLeft, Copy, RefreshCw } from 'lucide-react'
import { api, useCase } from '../api'
import { fillNotice, loadIdentity, type Identity } from '../lib/identity'
import { ago, shortUrl } from '../lib/format'
import { PageHeader } from '../components/Shell'
import { Button, ErrorNote, EvidenceMeter, LocalBadge, Skeleton, StatusPill, useToast, cx } from '../components/ui'

const EVENT: Record<string, string> = { sent: 'Notice sent', removed: 'Copy removed', still_live: 'Still online', reappeared: 'Reappeared', checked: 'Checked' }

export default function CaseDetail() {
  const { id = '' } = useParams()
  const q = useCase(id)
  const qc = useQueryClient()
  const toast = useToast()
  const [identity, setIdentity] = useState<Identity | null>(null)
  useEffect(() => { loadIdentity().then(setIdentity).catch(() => {}) }, [])
  const c = q.data

  if (q.isError) return <><PageHeader title="Case" /><div className="p-6"><ErrorNote error={q.error} onRetry={() => q.refetch()} /></div></>
  if (!c) return <><PageHeader title="Case" /><div className="p-6"><Skeleton className="h-64" /></div></>

  const recheck = async () => {
    try { await api(`/cases/${c.id}/recheck`, { method: 'POST' }); toast({ text: 'Checking now. Results appear in a minute.' }); setTimeout(() => qc.invalidateQueries({ queryKey: ['case', id] }), 15_000) } catch (e) { toast({ text: (e as Error).message, tone: 'error' }) }
  }
  const filled = fillNotice(c.notice_text, identity, new Date(c.sent_at))

  return (
    <>
      <PageHeader title={<span className="flex items-center gap-2.5"><Link to="/cases" aria-label="Back to cases" className="text-fg-3 hover:text-fg"><ArrowLeft className="size-4" /></Link><span className="font-mono num">SH-{String(c.number).padStart(4, '0')}</span><StatusPill status={c.status} /></span>}
        sub={`${c.route.label} · sent ${ago(c.sent_at)} · checked ${ago(c.checked_at)}`}>
        <Button onClick={recheck}><RefreshCw className="size-4" aria-hidden />Check now</Button>
      </PageHeader>
      <div className="grid gap-8 px-6 py-6 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <div className="flex flex-col gap-8">
          <section aria-label="Timeline" className="flex flex-col gap-3">
            <h2 className="text-small font-medium text-fg-2">Timeline</h2>
            <ol className="relative flex flex-col gap-4 border-l border-line-2 pl-5">
              {[...(c.events ?? [])].reverse().map((e, i) => (
                <li key={i} className="relative flex flex-col gap-0.5">
                  <span className={cx('absolute -left-[25px] top-1.5 size-2 rounded-full ring-4 ring-canvas', e.kind === 'removed' ? 'bg-ok' : e.kind === 'reappeared' || e.kind === 'still_live' ? 'bg-live' : 'bg-fg-3')} aria-hidden />
                  <span className="text-small font-medium">{EVENT[e.kind] ?? e.kind}</span>
                  <span className="text-cap text-fg-3"><time dateTime={e.at}>{new Date(e.at).toLocaleString()}</time>{e.detail ? ` · ${e.detail}` : ''}</span>
                </li>
              ))}
            </ol>
          </section>
          <section aria-label="Copies in this case" className="flex flex-col gap-2">
            <h2 className="text-small font-medium text-fg-2">Copies in this notice</h2>
            <ul className="flex flex-col divide-y divide-line rounded-card border border-line">
              {c.matches.map((m) => (
                <li key={m.id} className="row flex items-center gap-3 px-3 text-small">
                  <span className="w-48 truncate">{m.asset_title}</span>
                  <a href={m.url} target="_blank" rel="noopener noreferrer nofollow" className="flex-1 truncate font-mono text-[12px] text-fg-2 hover:text-accent-text">{shortUrl(m.url)}</a>
                  <EvidenceMeter level={m.evidence} />
                  <StatusPill status={m.status} />
                </li>
              ))}
            </ul>
          </section>
        </div>
        <section aria-label="Notice as sent" className="flex flex-col gap-2">
          <div className="flex items-center gap-2">
            <h2 className="text-small font-medium text-fg-2">Notice</h2>
            <LocalBadge>Your details filled from this browser</LocalBadge>
            <Button size="sm" variant="ghost" className="ml-auto" onClick={async () => { await navigator.clipboard.writeText(filled); toast({ text: 'Notice copied' }) }}><Copy className="size-3.5" aria-hidden />Copy</Button>
          </div>
          <pre className="max-h-[70vh] overflow-auto whitespace-pre-wrap rounded-card border border-line bg-surface p-4 font-mono text-[12px] leading-5 text-fg-2">{filled}</pre>
        </section>
      </div>
    </>
  )
}
