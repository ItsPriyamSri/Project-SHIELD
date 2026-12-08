import { Link } from 'react-router'
import { Radar } from 'lucide-react'
import { useScans, type Scan } from '../api'
import { useCtx } from '../lib/ctx'
import { ago, plural } from '../lib/format'
import { PageHeader, ScanButton } from '../components/Shell'
import { Empty, ErrorNote, Skeleton, StatusPill } from '../components/ui'

const SOURCE: Record<string, string> = { web: 'Web search', telegram: 'Telegram', youtube: 'YouTube', lens: 'Google Lens', known_sites: 'Known sites', fixture: 'Test fixture' }

export default function Scans() {
  const { me } = useCtx()
  const q = useScans()
  const off = Object.entries(me.instance.sources).filter(([, on]) => !on).map(([k]) => SOURCE[k] ?? k)

  return (
    <>
      <PageHeader title="Scans" sub={me.scan_frequency === 'off' ? 'Automatic scans are off' : `Automatic scans run ${me.scan_frequency}`}><ScanButton /></PageHeader>
      <div className="flex flex-col gap-6 px-6 py-6">
        {off.length ? <p className="text-small text-fg-3">Not configured on this instance: {off.join(', ')}. Add the keys to enable them.</p> : null}
        {q.isError ? <ErrorNote error={q.error} onRetry={() => q.refetch()} /> : null}
        {q.isPending ? <div className="flex flex-col gap-2">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-20" />)}</div> : null}
        {q.data && !q.data.length ? <Empty icon={Radar} title="No scans yet" action={<ScanButton />}>A scan searches every source for each fingerprinted item and checks what it finds.</Empty> : null}
        <ol className="flex flex-col gap-3">{(q.data ?? []).map((s) => <ScanRow key={s.id} s={s} />)}</ol>
      </div>
    </>
  )
}

function ScanRow({ s }: { s: Scan }) {
  const sources = [...new Set([...Object.keys(s.counts ?? {}), ...Object.keys(s.errors ?? {})])]
  const found = Object.values(s.counts ?? {}).reduce((n, c) => n + (c.matches ?? 0), 0)
  return (
    <li className="flex flex-col gap-3 rounded-card border border-line bg-surface px-4 py-3">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-small">
        <StatusPill status={s.status} />
        <span className="font-medium">{s.trigger === 'manual' ? 'Manual scan' : 'Scheduled scan'}</span>
        <span className="text-fg-3">started {ago(s.started_at)}{s.finished_at ? ` · finished ${ago(s.finished_at)}` : ''}</span>
        {s.status === 'running' && s.pending ? <span className="text-fg-3 num">{plural(s.pending, 'item')} left</span> : null}
        {found ? <Link to="/matches?status=new" className="ml-auto text-accent-text hover:underline num">{plural(found, 'new match', 'new matches')}</Link> : <span className="ml-auto text-fg-3">No new matches</span>}
      </div>
      {sources.length ? (
        <table className="w-full text-small">
          <thead className="sr-only"><tr><th>Source</th><th>Searches</th><th>Pages found</th><th>Matches</th><th>Problem</th></tr></thead>
          <tbody>
            {sources.map((k) => {
              const c = s.counts?.[k] ?? {}
              const err = s.errors?.[k]
              return (
                <tr key={k} className="border-t border-line">
                  <td className="py-1.5 pr-3 sm:w-36 text-fg-2">{SOURCE[k] ?? k}</td>
                  <td className="whitespace-nowrap py-1.5 pr-3 text-fg-3 num">{c.queried ?? 0} searches</td>
                  <td className="whitespace-nowrap py-1.5 pr-3 text-fg-3 num">{c.candidates ?? 0} pages</td>
                  <td className="whitespace-nowrap py-1.5 pr-3 num">{c.matches ?? 0} matches</td>
                  <td className="py-1.5 text-live-text">{err ?? ''}</td>
                </tr>
              )
            })}
          </tbody>
        </table>
      ) : null}
    </li>
  )
}
