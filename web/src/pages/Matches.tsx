import { useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { X, SearchX } from 'lucide-react'
import { useMatches, type Match } from '../api'
import { useCtx } from '../lib/ctx'
import { ago, host } from '../lib/format'
import { verdict, EVIDENCE_LABEL } from '../lib/words'
import { PageHeader } from '../components/Shell'
import { Stage, useDecide } from '../components/Stage'
import { Button, Empty, ErrorNote, EvidenceMeter, FingerprintChip, PlatformIcon, Segmented, Skeleton, StatusPill, useKeys, inputCls, cx } from '../components/ui'

const STATUS_TABS = [
  { value: 'new', label: 'Needs review' },
  { value: 'confirmed', label: 'Confirmed' },
  { value: 'actioned', label: 'Sent' },
  { value: 'removed', label: 'Removed' },
  { value: 'dismissed', label: 'Dismissed' },
  { value: 'all', label: 'All' },
] as const

export default function Matches() {
  const { w } = useCtx()
  const [params, setParams] = useSearchParams()
  const status = params.get('status') ?? 'new'
  const filter = {
    status: status === 'all' ? undefined : status,
    min_evidence: params.get('min_evidence') ?? undefined,
    platform: params.get('platform') ?? undefined,
    asset_id: params.get('asset_id') ?? undefined,
    collection_id: params.get('collection_id') ?? undefined,
  }
  const q = useMatches(filter)
  const rows = useMemo(() => q.data ?? [], [q.data])
  const openId = params.get('open')
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const [cursor, setCursor] = useState(0)
  const d = useDecide()

  const set = (k: string, v: string | null) => setParams((p) => { if (v) p.set(k, v); else p.delete(k); if (k !== 'open') p.delete('open'); return p }, { replace: true })
  const toggle = (id: string) => setSelected((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n })
  const ids = [...selected].filter((id) => rows.some((r) => r.id === id))
  const openIdx = rows.findIndex((r) => r.id === openId)

  useKeys({
    j: () => { const i = Math.min((openIdx >= 0 ? openIdx : cursor) + 1, rows.length - 1); setCursor(i); if (rows[i]) set('open', rows[i]!.id) },
    k: () => { const i = Math.max((openIdx >= 0 ? openIdx : cursor) - 1, 0); setCursor(i); if (rows[i]) set('open', rows[i]!.id) },
    x: () => { const r = rows[openIdx >= 0 ? openIdx : cursor]; if (r) toggle(r.id) },
    escape: () => (openId ? set('open', null) : setSelected(new Set())),
  }, rows.length > 0)

  const active = Object.entries(filter).filter(([k, v]) => v && k !== 'status')

  return (
    <>
      <PageHeader title="Matches" sub={q.data ? `${rows.length} shown` : undefined}>
        <Segmented label="Status" value={status} onChange={(v) => { set('status', v); setSelected(new Set()) }} options={STATUS_TABS.map((t) => ({ value: t.value, label: t.label }))} />
      </PageHeader>
      <div className="flex flex-wrap items-center gap-2 border-b border-line px-6 py-2">
        {w.pro ? (
          <select aria-label="Minimum evidence" value={filter.min_evidence ?? ''} onChange={(e) => set('min_evidence', e.target.value || null)} className={cx(inputCls, 'h-7 text-small')}>
            <option value="">Any evidence</option>
            <option value="L2">Visual or better</option>
            <option value="L3">Fingerprint only</option>
          </select>
        ) : null}
        <select aria-label="Platform" value={filter.platform ?? ''} onChange={(e) => set('platform', e.target.value || null)} className={cx(inputCls, 'h-7 text-small')}>
          <option value="">All places</option>
          <option value="web">Websites</option>
          <option value="telegram">Telegram</option>
          <option value="youtube">YouTube</option>
        </select>
        {active.filter(([k]) => k === 'asset_id' || k === 'collection_id').map(([k]) => (
          <Button key={k} size="sm" variant="ghost" onClick={() => set(k, null)}>{k === 'asset_id' ? `One ${w.asset}` : `One ${w.group}`} <X className="size-3" aria-label="Clear filter" /></Button>
        ))}
        {w.pro ? <span className="ml-auto text-cap text-fg-3">J/K move · X select · C/D/A decide</span> : null}
      </div>

      <div className={cx('grid min-h-0', openId && 'lg:grid-cols-[minmax(0,1fr)_minmax(0,1.25fr)]')}>
        <div className="min-w-0 px-6 py-4">
          {q.isError ? <ErrorNote error={q.error} onRetry={() => q.refetch()} /> : null}
          {q.isPending ? <div className="flex flex-col gap-1.5">{Array.from({ length: 6 }, (_, i) => <Skeleton key={i} className="h-9" />)}</div> : null}
          {q.data && !rows.length ? (
            <Empty icon={SearchX} title={status === 'new' ? 'Nothing waiting for review' : 'No matches here'}>
              {status === 'new' ? 'New copies appear here after each scan.' : 'Try another status or clear the filters.'}
            </Empty>
          ) : null}
          {rows.length ? (
            <table className="w-full text-small">
              <thead className="text-left text-cap text-fg-3">
                <tr className="border-b border-line">
                  <th className="w-8 py-2"><input type="checkbox" aria-label="Select all" checked={ids.length === rows.length} onChange={(e) => setSelected(e.target.checked ? new Set(rows.map((r) => r.id)) : new Set())} className="size-3.5 accent-[var(--color-accent)]" /></th>
                  <th className="py-2 font-medium">{w.asset[0]!.toUpperCase() + w.asset.slice(1)}</th>
                  <th className="hidden py-2 font-medium sm:table-cell">Where</th>
                  {!openId ? <th className="hidden py-2 font-medium md:table-cell">Verdict</th> : null}
                  <th className="hidden w-px whitespace-nowrap py-2 pr-3 font-medium sm:table-cell">Evidence</th>
                  <th className="w-px whitespace-nowrap py-2 pr-3 font-medium">Status</th>
                  {!openId ? <th className="hidden py-2 text-right font-medium sm:table-cell">Found</th> : null}
                </tr>
              </thead>
              <tbody>
                {rows.map((m, i) => (
                  <MatchRow key={m.id} m={m} open={m.id === openId} focus={i === cursor && !openId} checked={selected.has(m.id)} compact={Boolean(openId)}
                    onToggle={() => toggle(m.id)} onOpen={() => { setCursor(i); set('open', m.id) }} pro={w.pro} />
                ))}
              </tbody>
            </table>
          ) : null}
        </div>
        {openId ? (
          <aside aria-label="Match detail" className="relative min-w-0 border-l border-line py-4 pl-6 pr-12 lg:sticky lg:top-14 lg:max-h-[calc(100dvh-56px)] lg:overflow-y-auto">
            <Button size="sm" variant="ghost" className="absolute right-4 top-3 z-10" aria-label="Close detail" onClick={() => set('open', null)}><X className="size-4" /></Button>
            <Stage id={openId} compact position={openIdx >= 0 ? `${openIdx + 1} of ${rows.length}` : undefined} />
          </aside>
        ) : null}
      </div>

      {ids.length ? (
        <div role="region" aria-label="Bulk actions" className="pop fixed bottom-5 left-1/2 z-40 flex -translate-x-1/2 items-center gap-2 py-1.5 pl-4 pr-1.5 animate-[rise_180ms_var(--ease-out)]">
          <span className="text-small num">{ids.length} selected</span>
          <Button size="sm" variant="primary" onClick={() => { d.takeDown(ids); setSelected(new Set()) }}>{w.pro ? 'Take action' : 'Take them down'}</Button>
          {w.pro ? <Button size="sm" onClick={() => { d.decide(ids, 'confirmed', `Confirmed ${ids.length}`); setSelected(new Set()) }}>Confirm</Button> : null}
          <Button size="sm" onClick={() => { d.decide(ids, 'dismissed', `Dismissed ${ids.length}`); setSelected(new Set()) }}>{w.pro ? 'Dismiss' : 'Mark as fine'}</Button>
          <Button size="sm" variant="ghost" aria-label="Clear selection" onClick={() => setSelected(new Set())}><X className="size-3.5" /></Button>
        </div>
      ) : null}
    </>
  )
}

function MatchRow({ m, open, focus, checked, compact, pro, onToggle, onOpen }: { m: Match; open: boolean; focus: boolean; checked: boolean; compact: boolean; pro: boolean; onToggle: () => void; onOpen: () => void }) {
  return (
    <tr onClick={onOpen} aria-selected={open} className={cx('row cursor-pointer border-b border-line', open ? 'bg-active' : 'hover:bg-hover', focus && 'outline outline-1 -outline-offset-1 outline-line-3')}>
      <td onClick={(e) => e.stopPropagation()}><input type="checkbox" aria-label={`Select ${m.asset_title} on ${host(m.url)}`} checked={checked} onChange={onToggle} className="size-3.5 accent-[var(--color-accent)]" /></td>
      <td className="max-w-0 pr-3">
        <span className="flex items-center gap-2"><span className="hidden sm:contents"><FingerprintChip hash={m.fp_hash} /></span><span className="truncate">{m.collection_title && !compact ? <span className="hidden text-fg-3 sm:inline">{m.collection_title} · </span> : null}{m.asset_title}</span></span>
        <Link to={`?open=${m.id}`} onClick={(e) => { e.preventDefault(); onOpen() }} className="block truncate text-cap text-fg-3 sm:hidden">{host(m.url)}</Link>
      </td>
      <td className="hidden max-w-0 pr-3 sm:table-cell">
        <Link to={`?open=${m.id}`} onClick={(e) => { e.preventDefault(); onOpen() }} className="flex items-center gap-1.5 text-fg-2"><PlatformIcon platform={m.platform} className="size-3.5" /><span className="truncate">{host(m.url)}</span></Link>
      </td>
      {!compact ? <td className="hidden max-w-0 truncate pr-3 text-fg-2 md:table-cell">{verdict(m)}</td> : null}
      <td className="hidden w-px whitespace-nowrap pr-3 sm:table-cell"><span className="inline-flex items-center gap-1.5"><EvidenceMeter level={m.evidence} />{pro && !compact ? <span className="text-cap text-fg-3">{EVIDENCE_LABEL[m.evidence]}</span> : null}</span></td>
      <td className="w-px whitespace-nowrap pr-3"><StatusPill status={m.status} /></td>
      {!compact ? <td className="hidden text-right text-fg-3 sm:table-cell num">{ago(m.created_at)}</td> : null}
    </tr>
  )
}
