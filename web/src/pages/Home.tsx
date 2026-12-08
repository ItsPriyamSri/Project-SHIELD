import { useEffect, useMemo } from 'react'
import { Link, useSearchParams } from 'react-router'
import { Check, Upload, Radar, Fingerprint as FpIcon } from 'lucide-react'
import { useAssets, useCases, useCollections, useMatches, useScans, type Case, type Match } from '../api'
import { useCtx } from '../lib/ctx'
import { ago, host, plural } from '../lib/format'
import { verdict } from '../lib/words'
import { PageHeader, ScanButton } from '../components/Shell'
import { Stage } from '../components/Stage'
import { EvidenceMeter, ErrorNote, FingerprintChip, PlatformIcon, Skeleton, StatusPill, useKeys, cx } from '../components/ui'

const RANK = { L3: 0, L2: 1, L1: 2 } as const
/** Open queue order: needs-review first, then strongest evidence, then newest. */
const byQueue = (a: Match, b: Match) =>
  (a.status === 'new' ? 0 : 1) - (b.status === 'new' ? 0 : 1) || RANK[a.evidence] - RANK[b.evidence] || b.created_at.localeCompare(a.created_at)

/**
 * Home, proof-first: the most urgent open match fills the top as a compare stage; the rest of the queue
 * runs below as a filmstrip rail grouped by state. Course adds a leak strip; Catalog puts a smaller stage
 * beside a dense queue and a title board.
 */
export function Home() {
  const { w } = useCtx()
  const matches = useMatches({})
  const cases = useCases()
  const assets = useAssets()
  const scans = useScans()
  const [params, setParams] = useSearchParams()

  const open = useMemo(() => (matches.data ?? []).filter((m) => m.status === 'new' || m.status === 'confirmed').sort(byQueue), [matches.data])
  const sel = params.get('m') && open.some((m) => m.id === params.get('m')) ? params.get('m')! : open[0]?.id ?? null
  const idx = sel ? open.findIndex((m) => m.id === sel) : -1
  const pick = (id: string) => setParams((p) => { p.set('m', id); return p }, { replace: true })
  // From a rail far below the fold: bring the stage (and its heading) into view so the change is seen.
  const pickAndShow = (id: string) => {
    pick(id)
    const stage = document.getElementById('home-stage')
    stage?.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' })
    stage?.focus({ preventScroll: true })
  }

  useKeys({
    j: () => open[idx + 1] && pick(open[idx + 1]!.id),
    k: () => idx > 0 && pick(open[idx - 1]!.id),
  }, open.length > 1)

  if (matches.isError) return <><PageHeader title={w.homeTitle} /><div className="p-6"><ErrorNote error={matches.error} onRetry={() => matches.refetch()} /></div></>
  const failed = [assets, scans].find((q) => q.isError)
  if (failed) return <><PageHeader title={w.homeTitle} /><div className="p-6"><ErrorNote error={failed.error} onRetry={() => failed.refetch()} /></div></>
  if (matches.isPending || assets.isPending || scans.isPending) return <HomeSkeleton title={w.homeTitle} />

  const needs = open.filter((m) => m.status === 'new').length
  const sites = new Set(open.map((m) => host(m.url))).size
  const live = (cases.data ?? []).filter((c) => c.status === 'still_live' || c.status === 'reappeared')
  const removed = (cases.data ?? []).filter((c) => c.status === 'removed').slice(0, 8)
  const running = scans.data?.find((s) => s.status === 'running')

  const summary = open.length
    ? `Found ${plural(open.length, 'copy', 'copies')} on ${plural(sites, 'site')}. ${needs ? `${needs} need${needs === 1 ? 's' : ''} your decision.` : 'All checked; ready to send.'}`
    : live.length ? `${plural(live.length, 'notice')} still waiting on removal.` : 'Nothing needs you right now.'

  const firstRun = !assets.data?.length || !scans.data?.length
  const position = idx >= 0 && open.length > 1 ? `${idx + 1} of ${open.length}` : undefined

  return (
    <>
      <PageHeader title={w.homeTitle} sub={running ? `Scanning now · started ${ago(running.started_at)}` : summary}>
        <ScanButton />
      </PageHeader>
      <div className="flex flex-col gap-8 px-6 py-6">
        {firstRun ? <FirstRun hasAssets={Boolean(assets.data?.length)} hasReady={Boolean(assets.data?.some((a) => a.fp_status === 'ready'))} /> : null}
        {w.mode === 'course' ? <LeakStrip matches={open} /> : null}

        {w.mode === 'catalog' ? (
          <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)]">
            <section aria-label="Current match" className="min-w-0">{sel ? <Stage id={sel} compact position={position} /> : <AllClear firstRun={firstRun} />}</section>
            <div className="flex min-w-0 flex-col gap-6">
              <DenseQueue open={open} sel={sel} onPick={pick} />
              <TitleBoard />
            </div>
          </div>
        ) : (
          <section id="home-stage" tabIndex={-1} aria-label="Current match" className="mx-auto w-full max-w-[1120px] scroll-mt-4 focus:outline-none">
            {sel ? <Stage id={sel} position={position} /> : <AllClear firstRun={firstRun} />}
            {open.length > 1 ? <p className="mt-3 text-cap text-fg-3">Press <kbd className="font-mono">J</kbd> / <kbd className="font-mono">K</kbd> for the next or previous copy.</p> : null}
          </section>
        )}

        {w.mode !== 'catalog' ? (
          <div className="flex flex-col gap-6 border-t border-line pt-6">
            <Rail title="Needs your decision" items={open.filter((m) => m.status === 'new')} sel={sel} onPick={pickAndShow} />
            <Rail title="Ready to send" items={open.filter((m) => m.status === 'confirmed')} sel={sel} onPick={pickAndShow} />
            <CaseRail title="Sent, still up" cases={live} />
            <CaseRail title="Recently removed" cases={removed} />
          </div>
        ) : (
          <div className="grid gap-6 border-t border-line pt-6 md:grid-cols-2">
            <CaseRail title="Sent, still up" cases={live} />
            <CaseRail title="Recently removed" cases={removed} />
          </div>
        )}
      </div>
    </>
  )
}

function HomeSkeleton({ title }: { title: string }) {
  return (
    <>
      <PageHeader title={title} />
      <div className="mx-auto flex w-full max-w-[1120px] flex-col gap-4 p-6">
        <Skeleton className="h-7 w-96" />
        <div className="grid grid-cols-2 gap-2"><Skeleton className="aspect-video" /><Skeleton className="aspect-video" /></div>
        <Skeleton className="h-8 w-80" />
      </div>
    </>
  )
}

function AllClear({ firstRun }: { firstRun: boolean }) {
  if (firstRun) return null
  return (
    <div className="flex flex-col items-start gap-2 rounded-card border border-line bg-surface px-6 py-10">
      <Check className="size-5 text-ok-text" aria-hidden />
      <h2 className="text-title font-semibold">No open copies.</h2>
      <p className="max-w-[56ch] text-fg-2">Every match is decided. Shield keeps scanning on your schedule and checks sent notices daily.</p>
    </div>
  )
}

/** First-run checklist: upload, fingerprint, scan. Each step names what happens next. */
function FirstRun({ hasAssets, hasReady }: { hasAssets: boolean; hasReady: boolean }) {
  const { w } = useCtx()
  const steps = [
    { done: hasAssets, icon: Upload, title: `Upload your ${w.assets}`, body: 'Originals stay in your storage. Shield keeps a fingerprint of each.', action: <Link to="/library?upload=1" className="text-small font-medium text-accent-text hover:underline">Upload</Link> },
    { done: hasReady, icon: FpIcon, title: 'Fingerprinting', body: 'A few seconds for photos, about a minute per hour of video.', action: hasAssets && !hasReady ? <span className="text-small text-fg-3">Working…</span> : null },
    { done: false, icon: Radar, title: 'Run the first scan', body: 'Searches the web, Telegram and YouTube, then checks each copy against your fingerprints.', action: hasReady ? <ScanButton size="sm" /> : null },
  ]
  return (
    <section aria-labelledby="fr" className="flex flex-col gap-4 rounded-card border border-line bg-surface p-6">
      <h2 id="fr" className="text-title font-semibold">Three steps to your first match</h2>
      <ol className="grid gap-4 md:grid-cols-3">
        {steps.map((s, i) => (
          <li key={i} className={cx('flex flex-col gap-2 border-t pt-4', s.done ? 'border-ok/50' : 'border-line-2')}>
            <span className="flex items-center gap-2 font-medium">
              {s.done ? <Check className="size-4 text-ok-text" aria-label="Done" /> : <s.icon className="size-4 text-fg-3" aria-hidden />}
              {s.title}
            </span>
            <span className="text-small text-fg-2">{s.body}</span>
            {!s.done ? s.action : null}
          </li>
        ))}
      </ol>
    </section>
  )
}

/** Course: one bar per course, one notch per leaking channel. One notice per channel. */
function telegramChannel(url: string) {
  try { return new URL(url).pathname.split('/').filter((s) => s && s !== 's')[0] ?? host(url) } catch { return host(url) }
}

function LeakStrip({ matches }: { matches: Match[] }) {
  const cols = useCollections()
  const by = new Map<string, { title: string; channels: Map<string, number>; lessons: Set<string> }>()
  for (const m of matches) {
    const key = m.collection_id ?? 'none'
    const g = by.get(key) ?? { title: m.collection_title ?? 'Single lessons', channels: new Map(), lessons: new Set() }
    const ch = m.platform === 'telegram' ? telegramChannel(m.url) : host(m.url)
    g.channels.set(ch, (g.channels.get(ch) ?? 0) + 1)
    g.lessons.add(m.asset_id)
    by.set(key, g)
  }
  if (!by.size) return null
  return (
    <section aria-label="Where your courses leaked" className="flex flex-col gap-3">
      {[...by.entries()].map(([id, g]) => {
        const total = cols.data?.find((c) => c.id === id)?.asset_count
        return (
          <div key={id} className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-card border border-line bg-surface px-4 py-3">
            <span className="font-medium">{g.title}</span>
            <span className="text-small text-fg-3 num">{g.lessons.size}{total ? ` of ${total}` : ''} lessons leaked</span>
            <span className="flex flex-wrap gap-1.5">
              {[...g.channels.entries()].map(([ch, n]) => (
                <span key={ch} className="inline-flex items-center gap-1.5 rounded-full border border-live/30 bg-live-subtle/40 px-2 py-0.5 text-cap text-live-text">
                  {ch} <span className="num text-fg-3">{n}</span>
                </span>
              ))}
            </span>
            <Link to={`/matches?collection_id=${id === 'none' ? '' : id}`} className="ml-auto text-small text-accent-text hover:underline">One notice per channel</Link>
          </div>
        )
      })}
    </section>
  )
}

function RailCard({ m, active, onPick }: { m: Match; active: boolean; onPick: () => void }) {
  return (
    <li className="w-[248px] shrink-0 snap-start">
      <button onClick={onPick} aria-current={active || undefined}
        className={cx('flex h-full w-full flex-col gap-2 rounded-card border p-3 text-left transition-[border-color,background-color] duration-150',
          active ? 'border-accent bg-elevated' : 'border-line bg-surface hover:border-line-3 hover:bg-elevated')}>
        <span className="flex items-center gap-2 text-cap text-fg-3">
          <FingerprintChip hash={m.fp_hash} />
          <span className="truncate">{m.asset_title}</span>
        </span>
        <span className="line-clamp-2 text-small font-medium text-fg">{verdict(m)}</span>
        <span className="mt-auto flex items-center gap-1.5 text-cap text-fg-2">
          <PlatformIcon platform={m.platform} className="size-3.5" />
          <span className="truncate">{host(m.url)}</span>
          <span className="ml-auto"><EvidenceMeter level={m.evidence} /></span>
        </span>
      </button>
    </li>
  )
}

function Rail({ title, items, sel, onPick }: { title: string; items: Match[]; sel: string | null; onPick: (id: string) => void }) {
  if (!items.length) return null
  return (
    <section aria-label={title} className="flex flex-col gap-2.5">
      <h2 className="flex items-baseline gap-2 text-small font-medium text-fg-2">{title} <span className="num text-fg-3">{items.length}</span></h2>
      <ul className="-mx-1 flex snap-x gap-2.5 overflow-x-auto px-1 pb-2">
        {items.map((m) => <RailCard key={m.id} m={m} active={m.id === sel} onPick={() => onPick(m.id)} />)}
      </ul>
    </section>
  )
}

function CaseRail({ title, cases }: { title: string; cases: Case[] }) {
  if (!cases.length) return null
  return (
    <section aria-label={title} className="flex flex-col gap-2.5">
      <h2 className="flex items-baseline gap-2 text-small font-medium text-fg-2">{title} <span className="num text-fg-3">{cases.length}</span></h2>
      <ul className="-mx-1 flex snap-x gap-2.5 overflow-x-auto px-1 pb-2">
        {cases.map((c) => (
          <li key={c.id} className="w-[248px] shrink-0 snap-start">
            <Link to={`/cases/${c.id}`} className="flex h-full flex-col gap-2 rounded-card border border-line bg-surface p-3 hover:border-line-3 hover:bg-elevated">
              <span className="flex items-center justify-between text-cap text-fg-3"><span className="font-mono num">SH-{String(c.number).padStart(4, '0')}</span><StatusPill status={c.status} /></span>
              <span className="truncate text-small font-medium">{host(c.url)}</span>
              <span className="text-cap text-fg-3">Sent {ago(c.sent_at)} · checked {ago(c.checked_at)}</span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  )
}

/** Catalog: dense open queue beside the stage. */
function DenseQueue({ open, sel, onPick }: { open: Match[]; sel: string | null; onPick: (id: string) => void }) {
  const ref = useMemo(() => ({ el: null as HTMLLIElement | null }), [])
  useEffect(() => { ref.el?.scrollIntoView({ block: 'nearest' }) }, [sel, ref])
  if (!open.length) return null
  return (
    <section aria-label="Open queue" className="flex flex-col gap-2">
      <div className="flex items-baseline gap-2">
        <h2 className="text-small font-medium text-fg-2">Open queue <span className="num text-fg-3">{open.length}</span></h2>
        <Link to="/review" className="ml-auto text-small text-accent-text hover:underline">Focus review</Link>
      </div>
      <ul className="max-h-[420px] overflow-y-auto rounded-card border border-line bg-surface">
        {open.map((m) => (
          <li key={m.id} ref={m.id === sel ? (el) => { ref.el = el } : undefined}>
            <button onClick={() => onPick(m.id)} aria-current={m.id === sel || undefined}
              className={cx('row grid w-full grid-cols-[auto_minmax(0,1fr)_minmax(0,1fr)_auto_auto] items-center gap-3 border-b border-line px-3 text-left text-small last:border-0',
                m.id === sel ? 'bg-active' : 'hover:bg-hover')}>
              <FingerprintChip hash={m.fp_hash} />
              <span className="truncate">{m.asset_title}</span>
              <span className="flex min-w-0 items-center gap-1.5 text-fg-2"><PlatformIcon platform={m.platform} className="size-3.5" /><span className="truncate">{host(m.url)}</span></span>
              <EvidenceMeter level={m.evidence} />
              <StatusPill status={m.status} />
            </button>
          </li>
        ))}
      </ul>
    </section>
  )
}

/** Catalog: titles ranked by open matches. */
function TitleBoard() {
  const { data } = useAssets()
  const rows = (data ?? []).filter((a) => a.open_matches > 0).sort((a, b) => b.open_matches - a.open_matches).slice(0, 10)
  if (!rows.length) return null
  const max = rows[0]!.open_matches
  return (
    <section aria-label="Most copied titles" className="flex flex-col gap-2">
      <h2 className="text-small font-medium text-fg-2">Most copied titles</h2>
      <ul className="flex flex-col gap-1">
        {rows.map((a) => (
          <li key={a.id}>
            <Link to={`/matches?asset_id=${a.id}`} className="grid grid-cols-[minmax(0,14rem)_1fr_auto] items-center gap-3 rounded-ctl px-2 py-1 text-small hover:bg-hover">
              <span className="flex min-w-0 items-center gap-2"><FingerprintChip hash={a.fp_hash} /><span className="truncate">{a.title}</span></span>
              <span className="h-1.5 rounded-full bg-hover"><span className="block h-full rounded-full bg-fg-3" style={{ width: `${(a.open_matches / max) * 100}%` }} /></span>
              <span className="num text-fg-2">{a.open_matches}</span>
            </Link>
          </li>
        ))}
      </ul>
      <Link to="/matches" className="inline-flex h-7 w-fit items-center rounded-ctl px-2 text-small font-medium text-fg-2 hover:bg-hover hover:text-fg">All matches</Link>
    </section>
  )
}
