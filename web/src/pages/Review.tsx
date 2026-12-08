import { useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router'
import { CheckCheck } from 'lucide-react'
import { useMatches } from '../api'
import { PageHeader } from '../components/Shell'
import { Stage } from '../components/Stage'
import { Empty, ErrorNote, Kbd, Skeleton, useKeys } from '../components/ui'

/**
 * Focus Review: one unverified match at a time, keyboard first. The queue is frozen when the page opens
 * so deciding a match does not reshuffle what comes next.
 */
export default function Review() {
  const q = useMatches({ status: 'new' })
  const [order, setOrder] = useState<string[] | null>(null)
  const [i, setI] = useState(0)
  useEffect(() => { if (q.data && order === null) setOrder(q.data.map((m) => m.id)) }, [q.data, order])
  const done = useMemo(() => new Set((order ?? []).filter((id) => !q.data?.some((m) => m.id === id))), [order, q.data])
  const id = order?.[i]

  // Auto-advance once the current one is decided (only the first time, so K can step back to it).
  const advanced = useRef(new Set<string>())
  useEffect(() => {
    if (id && done.has(id) && !advanced.current.has(id)) { advanced.current.add(id); setI((n) => n + 1) }
  }, [id, done])

  useKeys({
    j: () => order && setI((n) => Math.min(n + 1, order.length)),
    k: () => setI((n) => Math.max(n - 1, 0)),
  }, Boolean(order?.length))

  const total = order?.length ?? 0
  return (
    <>
      <PageHeader title="Focus review" sub={total ? `${Math.min(i + 1, total)} of ${total} · ${done.size} decided` : undefined}>
        <span className="hidden items-center gap-1.5 text-cap text-fg-3 md:flex"><Kbd>J</Kbd><Kbd>K</Kbd> move <Kbd>C</Kbd> confirm <Kbd>D</Kbd> dismiss <Kbd>A</Kbd> take action</span>
      </PageHeader>
      {total ? <div className="h-0.5 bg-hover" aria-hidden><div className="h-full bg-accent transition-[width] duration-300" style={{ width: `${(done.size / total) * 100}%` }} /></div> : null}
      <div className="mx-auto w-full max-w-[1120px] px-6 py-6">
        {q.isError ? <ErrorNote error={q.error} onRetry={() => q.refetch()} /> : null}
        {q.isPending ? <Skeleton className="aspect-[21/9]" /> : null}
        {order && (!total || i >= total) ? (
          <Empty icon={CheckCheck} title={total ? 'Queue cleared' : 'Nothing to review'} action={<Link to="/matches?status=confirmed" className="text-small font-medium text-accent-text hover:underline">See confirmed matches</Link>}>
            {total ? `You decided ${done.size} of ${total}.` : 'New matches land here after each scan.'}
          </Empty>
        ) : id ? <Stage key={id} id={id} position={`${i + 1} of ${total}`} /> : null}
      </div>
    </>
  )
}
