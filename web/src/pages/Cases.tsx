import { Link } from 'react-router'
import { FileCheck2 } from 'lucide-react'
import { useCases } from '../api'
import { ago, host } from '../lib/format'
import { PageHeader } from '../components/Shell'
import { Empty, ErrorNote, Skeleton, StatusPill } from '../components/ui'

export default function Cases() {
  const q = useCases()
  const counts = (q.data ?? []).reduce<Record<string, number>>((a, c) => ({ ...a, [c.status]: (a[c.status] ?? 0) + 1 }), {})
  return (
    <>
      <PageHeader title="Cases" sub={q.data?.length ? `${counts.removed ?? 0} removed · ${(counts.sent ?? 0) + (counts.still_live ?? 0)} waiting · ${counts.reappeared ?? 0} reappeared` : undefined} />
      <div className="px-6 py-4">
        {q.isError ? <ErrorNote error={q.error} onRetry={() => q.refetch()} /> : null}
        {q.isPending ? <div className="flex flex-col gap-1.5">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-10" />)}</div> : null}
        {q.data && !q.data.length ? <Empty icon={FileCheck2} title="No notices sent yet">After you send a notice and record it, Shield checks every day whether the copy came down.</Empty> : null}
        {q.data?.length ? (
          <table className="w-full text-small">
            <thead className="text-left text-cap text-fg-3">
              <tr className="border-b border-line"><th className="w-px whitespace-nowrap py-2 pr-6 font-medium">Case</th><th className="py-2 font-medium">Site</th><th className="hidden py-2 font-medium md:table-cell">Sent to</th><th className="w-px whitespace-nowrap py-2 pr-6 font-medium">Status</th><th className="hidden w-px whitespace-nowrap py-2 pr-6 text-right font-medium sm:table-cell">Sent</th><th className="hidden w-px whitespace-nowrap py-2 text-right font-medium lg:table-cell">Last checked</th></tr>
            </thead>
            <tbody>
              {q.data.map((c) => (
                <tr key={c.id} className="row border-b border-line hover:bg-hover">
                  <td className="pr-6"><Link to={`/cases/${c.id}`} className="font-mono text-accent-text hover:underline num">SH-{String(c.number).padStart(4, '0')}</Link></td>
                  <td className="max-w-0 truncate pr-3">{host(c.url)}{c.match_count > 1 ? <span className="text-fg-3"> · {c.match_count} copies</span> : null}</td>
                  <td className="hidden max-w-0 truncate pr-3 text-fg-2 md:table-cell">{c.route.label}</td>
                  <td className="whitespace-nowrap pr-6"><StatusPill status={c.status} /></td>
                  <td className="hidden whitespace-nowrap pr-6 text-right text-fg-3 sm:table-cell num">{ago(c.sent_at)}</td>
                  <td className="hidden whitespace-nowrap text-right text-fg-3 lg:table-cell num">{ago(c.checked_at)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : null}
      </div>
    </>
  )
}
