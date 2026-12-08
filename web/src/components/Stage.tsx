import { useState } from 'react'
import { useNavigate } from 'react-router'
import { ExternalLink, ChevronDown } from 'lucide-react'
import { api, useMatch, useMe, useSetMatchStatus, type Match, type MatchDetail } from '../api'
import { ago, host, shortUrl, timecode } from '../lib/format'
import { verdict, words } from '../lib/words'
import { CompareView } from './Compare'
import { Button, ErrorNote, EvidenceMeter, FingerprintChip, PlatformIcon, Skeleton, StatusPill, SuggestedTag, useKeys, useToast, cx } from './ui'
import { useQueryClient } from '@tanstack/react-query'

/** Decide on a match with an undo toast. Shared by the stage, the table and Focus Review. */
export function useDecide() {
  const set = useSetMatchStatus()
  const toast = useToast()
  const qc = useQueryClient()
  const navigate = useNavigate()
  return {
    pending: set.isPending,
    decide(ids: string[], status: 'confirmed' | 'dismissed', label: string) {
      set.mutate({ ids, status }, {
        onSuccess: (r) => r.updated
          ? toast({ text: label, undo: () => set.mutate({ ids, status: 'new' }) })
          : toast({ text: 'Nothing changed: a notice was already sent for these.' }),
        onError: (e) => toast({ text: e.message, tone: 'error' }),
      })
    },
    takeDown(ids: string[]) {
      set.mutate({ ids, status: 'confirmed' }, {
        onSuccess: () => navigate(`/action?ids=${ids.join(',')}`),
        onError: (e) => toast({ text: e.message, tone: 'error' }),
      })
    },
    async ignoreSite(m: Pick<Match, 'url' | 'platform'>) {
      try {
        const r = await api<{ dismissed: number }>('/allowlist', { method: 'POST', json: { kind: 'domain', value: host(m.url), reason: 'Marked not mine from review' } })
        void qc.invalidateQueries({ queryKey: ['matches'] })
        toast({ text: `Ignoring ${host(m.url)} from now on${r.dismissed > 1 ? ` · ${r.dismissed} matches cleared` : ''}` })
      } catch (e) { toast({ text: (e as Error).message, tone: 'error' }) }
    },
  }
}

export function EvidenceCard({ m }: { m: MatchDetail }) {
  const s = m.scores
  const rows: [string, string | null][] = [
    ['Evidence', `${m.evidence} · ${m.evidence === 'L3' ? 'aligned fingerprint' : m.evidence === 'L2' ? 'visual match' : 'title and tags only'}`],
    ['Visual similarity', s.visual !== undefined ? s.visual.toFixed(2) : null],
    ['Aligned', s.alignedSeconds ? `${Math.round(s.alignedSeconds)} s in order` : null],
    ['Offset', s.offsetMs !== undefined && s.alignedSeconds ? `copy starts at your ${timecode(s.offsetMs)}` : null],
    ['Title / tags', s.intent ? (s.intent >= 1 ? 'Title plus release tags' : 'Title mentioned') : 'No mention'],
    ['Found by', m.source],
  ]
  return (
    <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-1.5 text-small">
      {rows.filter(([, v]) => v).map(([k, v]) => (
        <div key={k} className="contents"><dt className="text-fg-3">{k}</dt><dd className="font-mono num text-fg">{v}</dd></div>
      ))}
    </dl>
  )
}

export function ContextCard({ m }: { m: MatchDetail }) {
  const c = m.context
  if (!c && !m.page_text) return null
  return (
    <section className="flex flex-col gap-2 text-small">
      <h3 className="flex items-center gap-2 text-cap font-medium text-fg-2">Page context {c ? <SuggestedTag /> : null}</h3>
      {c ? (
        <ul className="flex flex-col gap-1 text-fg-2">
          <li>{c.credited === true ? 'Credits you or links back' : c.credited === false ? 'No credit to you' : 'Credit unclear'}</li>
          {c.uploader ? <li>Uploader: <span className="text-fg">{c.uploader}</span></li> : null}
          {c.licenseHint ? <li>Licence hint: {c.licenseHint}</li> : null}
          {c.fairUseHint && c.fairUseHint !== 'none' ? <li className="text-review-text">May be commentary or review (possible fair use). Check before sending.</li> : null}
          {c.reasons.slice(0, 3).map((r, i) => <li key={i} className="text-fg-3">{r}</li>)}
        </ul>
      ) : <p className="max-w-[68ch] text-fg-3 line-clamp-4">{m.page_text}</p>}
    </section>
  )
}

/**
 * The proof stage: one match, proof first. The copy beside your original, the verdict in words,
 * where it was found, and the decision. J/K are handled by the parent queue.
 */
export function Stage({ id, compact, position }: { id: string; compact?: boolean; position?: string }) {
  const { data: me } = useMe()
  const w = words(me)
  const q = useMatch(id)
  const d = useDecide()
  const [proof, setProof] = useState(w.pro)
  const m = q.data
  const navigate = useNavigate()

  useKeys({
    c: () => m && m.status === 'new' && d.decide([m.id], 'confirmed', 'Confirmed'),
    d: () => m && m.status !== 'dismissed' && d.decide([m.id], 'dismissed', 'Dismissed'),
    a: () => m && ['new', 'confirmed'].includes(m.status) && d.takeDown([m.id]),
  }, Boolean(m))

  if (q.isError) return <ErrorNote error={q.error} onRetry={() => q.refetch()} />
  if (!m) {
    return (
      <div className="flex flex-col gap-4">
        <Skeleton className="h-6 w-80" />
        <div className="grid grid-cols-2 gap-2"><Skeleton className="aspect-video" /><Skeleton className="aspect-video" /></div>
        <Skeleton className="h-8 w-96" />
      </div>
    )
  }
  const open = ['new', 'confirmed'].includes(m.status)

  return (
    <article className="flex flex-col gap-5" aria-label={`Match: ${m.asset_title} on ${host(m.url)}`}>
      <header className="flex flex-wrap items-start justify-between gap-x-6 gap-y-2">
        <div className="flex min-w-0 flex-col gap-1.5">
          <div className="flex items-center gap-2 text-small text-fg-2">
            <FingerprintChip hash={m.fp_hash} />
            <span className="truncate">{m.collection_title ? `${m.collection_title} · ` : ''}{m.asset_title}</span>
            {position ? <span className="text-fg-3 num">· {position}</span> : null}
          </div>
          <h2 className={cx('font-semibold tracking-[-0.01em] text-balance', compact ? 'text-heading' : 'text-title')}>{verdict(m)}</h2>
          <a href={m.url} target="_blank" rel="noopener noreferrer nofollow" className="group inline-flex min-w-0 items-center gap-1.5 text-small text-fg-2 hover:text-accent-text">
            <PlatformIcon platform={m.platform} className="size-3.5" />
            <span className="truncate font-mono text-[12px]">{shortUrl(m.url)}</span>
            <ExternalLink className="size-3 opacity-0 transition-opacity group-hover:opacity-100" aria-hidden />
          </a>
        </div>
        <div className="flex items-center gap-3 text-cap text-fg-3">
          <StatusPill status={m.case?.status === 'still_live' ? 'still_live' : m.status} />
          <EvidenceMeter level={m.evidence} showLabel={w.pro} />
          <span className="num">found {ago(m.created_at)}</span>
        </div>
      </header>

      <CompareView pairs={m.pairs} kind={m.asset_kind} scores={m.scores} durationS={m.duration_s} large={!compact} />

      <div className="flex flex-wrap items-center gap-2">
        {open ? (
          <>
            <Button variant="primary" onClick={() => d.takeDown([m.id])} loading={d.pending} kbd={w.pro ? 'A' : undefined}>
              {w.pro ? 'Take action' : "It's mine — take it down"}
            </Button>
            {w.pro && m.status === 'new' ? <Button onClick={() => d.decide([m.id], 'confirmed', 'Confirmed')} kbd="C">Confirm</Button> : null}
            <Button onClick={() => d.decide([m.id], 'dismissed', w.pro ? 'Dismissed' : 'Marked as fine')} kbd={w.pro ? 'D' : undefined}>
              {w.pro ? 'Dismiss' : "It's fine"}
            </Button>
            <Button variant="ghost" onClick={() => d.ignoreSite(m)}>{w.allow}</Button>
          </>
        ) : m.case ? (
          <Button variant="secondary" onClick={() => navigate(`/cases/${m.case!.id}`)}>Open case SH-{String(m.case.number).padStart(4, '0')}</Button>
        ) : m.status === 'dismissed' ? (
          <Button onClick={() => d.decide([m.id], 'confirmed', 'Restored')}>Restore</Button>
        ) : null}
        {!w.pro ? (
          <Button variant="ghost" className="ml-auto" aria-expanded={proof} onClick={() => setProof(!proof)}>
            Show proof <ChevronDown className={cx('size-3.5 transition-transform', proof && 'rotate-180')} />
          </Button>
        ) : null}
      </div>

      {proof ? (
        <div className="grid gap-6 border-t border-line pt-4 md:grid-cols-2">
          <EvidenceCard m={m} />
          <ContextCard m={m} />
        </div>
      ) : null}
    </article>
  )
}
