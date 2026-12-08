import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { NavLink, Outlet, useNavigate } from 'react-router'
import { Inbox, Layers, FolderOpen, Briefcase, Radar, Settings, Search, PanelLeftClose, PanelLeft, ScanSearch, Server, Cloud, Keyboard } from 'lucide-react'
import type { Me } from '@shield/shared'
import { DEMO, useAssets, useCases, useMatches, useStartScan, useUpdateMe, useScans } from '../api'
import { words } from '../lib/words'
import { host } from '../lib/format'
import { Button, Kbd, LocalBadge, cx, useKeys, useToast } from './ui'

const NAV = [
  { to: '/', label: 'Home', icon: Inbox, end: true },
  { to: '/matches', label: 'Matches', icon: Layers },
  { to: '/library', label: 'Library', icon: FolderOpen },
  { to: '/cases', label: 'Cases', icon: Briefcase },
  { to: '/scans', label: 'Scans', icon: Radar },
]

export function ScanButton({ size = 'md' }: { size?: 'sm' | 'md' }) {
  const scan = useStartScan()
  const toast = useToast()
  const navigate = useNavigate()
  const { data: scans } = useScans()
  const running = scans?.some((s) => s.status === 'running')
  return (
    <Button size={size} variant="primary" loading={scan.isPending} disabled={running}
      onClick={() => scan.mutate(undefined, {
        onSuccess: (r) => { toast({ text: `Scanning ${r.assets} item${r.assets === 1 ? '' : 's'}` }); navigate('/scans') },
        onError: (e) => toast({ text: e.message, tone: 'error' }),
      })}>
      <ScanSearch className="size-4" aria-hidden /> {running ? 'Scanning…' : 'Scan now'}
    </Button>
  )
}

const REPO_SELF_HOST = 'https://github.com/ItsPriyamSri/Project-SHIELD#run-it-yourself'

export function Shell({ me }: { me: Me }) {
  const [wide, setWide] = useState(() => localStorage.getItem('nav') !== 'collapsed')
  // Below 768px the sidebar is always an icon rail so content keeps its width (WCAG reflow).
  const [narrow, setNarrow] = useState(() => matchMedia('(max-width: 767px)').matches)
  useEffect(() => {
    const mq = matchMedia('(max-width: 767px)')
    const on = () => setNarrow(mq.matches)
    mq.addEventListener('change', on)
    return () => mq.removeEventListener('change', on)
  }, [])
  const collapsed = narrow || !wide
  const setCollapsed = (c: boolean) => setWide(!c)
  const [palette, setPalette] = useState(false)
  const [help, setHelp] = useState(false)
  const navigate = useNavigate()
  const w = words(me)
  const { data: newMatches } = useMatches({ status: 'new' })

  useEffect(() => { document.documentElement.dataset.density = me.density }, [me.density])
  useEffect(() => localStorage.setItem('nav', wide ? 'open' : 'collapsed'), [wide])

  useKeys({
    'mod+k': () => setPalette(true),
    'mod+\\': () => setWide((v) => !v),
    '?': () => setHelp(true),
    'g': () => { const off = (e: KeyboardEvent) => { window.removeEventListener('keydown', off); const t = { h: '/', m: '/matches', l: '/library', c: '/cases', s: '/scans' }[e.key]; if (t) navigate(t) }; window.addEventListener('keydown', off) },
  })

  return (
    <div className="flex h-dvh overflow-hidden">
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-50 focus:rounded-ctl focus:bg-fg focus:px-3 focus:py-1.5 focus:text-canvas">Skip to content</a>
      <nav aria-label="Main" className={cx('flex shrink-0 flex-col border-r border-line bg-surface transition-[width] duration-200 ease-out', collapsed ? 'w-[52px]' : 'w-[232px]')}>
        <div className="flex h-12 items-center gap-2 px-3.5">
          <svg viewBox="0 0 20 8" className="h-2 w-5 shrink-0" aria-hidden><rect width="4.4" height="8" fill="#E54D2E" /><rect x="5.2" width="4.4" height="8" fill="#FFC53D" /><rect x="10.4" width="4.4" height="8" fill="#12A594" /><rect x="15.6" width="4.4" height="8" fill="#3E63DD" /></svg>
          {!collapsed ? <span className="font-semibold tracking-[-0.01em]">Shield</span> : null}
          {!narrow ? <button onClick={() => setCollapsed(!collapsed)} className="ml-auto rounded p-1 text-fg-3 hover:bg-hover hover:text-fg" aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'} title="Toggle sidebar (⌘\)">
            {collapsed ? <PanelLeft className="size-4" /> : <PanelLeftClose className="size-4" />}
          </button> : null}
        </div>
        <button onClick={() => setPalette(true)} className={cx('mx-2 mb-2 flex h-8 items-center gap-2 rounded-ctl border border-line bg-canvas px-2 text-small text-fg-3 hover:border-line-2 hover:text-fg-2', collapsed && 'justify-center px-0')} aria-label="Search and commands">
          <Search className="size-3.5 shrink-0" />{!collapsed ? <><span className="flex-1 text-left">Search</span><Kbd>⌘K</Kbd></> : null}
        </button>
        <ul className="flex flex-col gap-px px-2">
          {NAV.map((n) => (
            <li key={n.to}>
              <NavLink to={n.to} end={n.end} title={collapsed ? n.label : undefined} aria-label={collapsed ? n.label : undefined}
                className={({ isActive }) => cx('relative flex h-8 items-center gap-2.5 rounded-ctl px-2 text-body transition-colors',
                  isActive ? 'bg-active text-fg before:absolute before:-left-2 before:inset-y-1.5 before:w-0.5 before:rounded-full before:bg-accent' : 'text-fg-2 hover:bg-hover hover:text-fg', collapsed && 'justify-center px-0')}>
                <n.icon className="size-4 shrink-0" strokeWidth={1.5} aria-hidden />
                {!collapsed ? <span className="flex-1">{n.to === '/' ? 'Home' : n.label}</span> : null}
                {!collapsed && n.to === '/matches' && newMatches?.length ? <span className="text-cap num text-review-text">{newMatches.length}</span> : null}
              </NavLink>
            </li>
          ))}
          <li className="my-2 border-t border-line" aria-hidden />
          <li>
            <NavLink to="/settings" title={collapsed ? 'Settings' : undefined} aria-label={collapsed ? 'Settings' : undefined} className={({ isActive }) => cx('relative flex h-8 items-center gap-2.5 rounded-ctl px-2 transition-colors', isActive ? 'bg-active text-fg before:absolute before:-left-2 before:inset-y-1.5 before:w-0.5 before:rounded-full before:bg-accent' : 'text-fg-2 hover:bg-hover hover:text-fg', collapsed && 'justify-center px-0')}>
              <Settings className="size-4 shrink-0" strokeWidth={1.5} aria-hidden />{!collapsed ? 'Settings' : null}
            </NavLink>
          </li>
        </ul>
        <div className={cx('mt-auto flex flex-col gap-2 border-t border-line p-3 text-cap text-fg-3', collapsed && 'items-center px-0')}>
          {!collapsed ? (
            <>
              {DEMO ? <span className="inline-flex items-center gap-1.5"><Cloud className="size-3.5" aria-hidden />Demo</span> : me.instance.selfHosted ? <LocalBadge>Self-hosted</LocalBadge> : <span className="inline-flex items-center gap-1.5"><Cloud className="size-3.5" aria-hidden />Hosted</span>}
              <span className="truncate" title={me.email}>{me.email}</span>
              <button onClick={() => setHelp(true)} className="inline-flex items-center gap-1.5 self-start hover:text-fg"><Keyboard className="size-3.5" aria-hidden />Shortcuts <Kbd>?</Kbd></button>
            </>
          ) : DEMO ? <Cloud className="size-4" aria-label="Demo" /> : me.instance.selfHosted ? <Server className="size-4 text-local-text" aria-label="Self-hosted" /> : <Cloud className="size-4" aria-label="Hosted" />}
        </div>
      </nav>

      <main id="main" className="min-w-0 flex-1 overflow-y-auto" tabIndex={-1}>
        {DEMO ? (
          <p className="border-b border-line bg-surface px-6 py-2 text-small text-fg-2">
            Demo with sample data from a real run. Nothing you do here is saved or sent anywhere.{' '}
            <a href={REPO_SELF_HOST} className="font-medium text-accent-text hover:underline">Run Shield yourself</a> to scan your own media.
          </p>
        ) : null}
        <Outlet context={{ me, w }} />
      </main>

      {palette ? <Palette me={me} onClose={() => setPalette(false)} /> : null}
      {help ? <HelpSheet pro={w.pro} onClose={() => setHelp(false)} /> : null}
    </div>
  )
}

/** Page header: title on the left, actions on the right. Typography carries hierarchy; no eyebrow labels. */
export function PageHeader({ title, sub, children }: { title: ReactNode; sub?: ReactNode; children?: ReactNode }) {
  return (
    <header className="sticky top-0 z-10 flex min-h-14 flex-wrap items-center gap-x-4 gap-y-2 border-b border-line bg-canvas/90 px-6 py-2.5 backdrop-blur-md">
      <div className="mr-auto flex min-w-0 flex-col">
        <h1 className="truncate text-heading font-semibold">{title}</h1>
        {sub ? <p className="truncate text-small text-fg-3">{sub}</p> : null}
      </div>
      {children}
    </header>
  )
}

function Dialog({ onClose, label, children, className }: { onClose: () => void; label: string; children: ReactNode; className?: string }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => { ref.current?.showModal() }, [])
  return (
    <dialog ref={ref} aria-label={label} onClose={onClose} onClick={(e) => e.target === ref.current && ref.current?.close()}
      className={cx('pop m-auto mt-[12vh] w-[min(640px,calc(100vw-32px))] rounded-dlg p-0 text-fg backdrop:backdrop-blur-[2px] open:animate-[rise_180ms_var(--ease-out)]', className)}>
      {children}
    </dialog>
  )
}

type Cmd = { id: string; label: string; hint?: string; group: string; run: () => void }

function Palette({ me, onClose }: { me: Me; onClose: () => void }) {
  const navigate = useNavigate()
  const [q, setQ] = useState('')
  const [sel, setSel] = useState(0)
  const { data: assets } = useAssets()
  const { data: matches } = useMatches({})
  const { data: cases } = useCases()
  const scan = useStartScan()
  const update = useUpdateMe()
  const toast = useToast()
  const go = (to: string) => () => navigate(to)

  const cmds = useMemo<Cmd[]>(() => [
    { id: 'scan', group: 'Actions', label: 'Scan now', run: () => scan.mutate(undefined, { onSuccess: () => navigate('/scans'), onError: (e) => toast({ text: e.message, tone: 'error' }) }) },
    { id: 'upload', group: 'Actions', label: 'Upload originals', run: go('/library?upload=1') },
    { id: 'review', group: 'Actions', label: 'Focus review: unverified matches', hint: 'J/K C D', run: go('/review') },
    { id: 'density', group: 'Actions', label: `Switch to ${me.density === 'compact' ? 'comfortable' : 'compact'} density`, run: () => update.mutate({ density: me.density === 'compact' ? 'comfortable' : 'compact' }) },
    { id: 'exp', group: 'Actions', label: `Switch to ${me.experience === 'pro' ? 'Guided' : 'Pro'} view`, run: () => update.mutate({ experience: me.experience === 'pro' ? 'guided' : 'pro' }) },
    ...NAV.map((n) => ({ id: n.to, group: 'Go to', label: n.label, run: go(n.to) })),
    { id: 'settings', group: 'Go to', label: 'Settings', run: go('/settings') },
    ...(assets ?? []).map((a) => ({ id: a.id, group: 'Library', label: a.title, hint: a.kind, run: go(`/library/${a.id}`) })),
    ...(matches ?? []).slice(0, 200).map((m) => ({ id: m.id, group: 'Matches', label: `${m.asset_title} · ${host(m.url)}`, hint: m.evidence, run: go(`/matches?open=${m.id}`) })),
    ...(cases ?? []).map((c) => ({ id: c.id, group: 'Cases', label: `SH-${String(c.number).padStart(4, '0')} · ${host(c.url)}`, run: go(`/cases/${c.id}`) })),
  ], [assets, matches, cases, me.density, me.experience])

  const list = useMemo(() => {
    const t = q.trim().toLowerCase()
    const hits = t ? cmds.filter((c) => c.label.toLowerCase().includes(t)) : cmds.filter((c) => c.group !== 'Matches' && c.group !== 'Library').concat(cmds.filter((c) => c.group === 'Library').slice(0, 5))
    return hits.slice(0, 40)
  }, [q, cmds])
  useEffect(() => setSel(0), [q])

  const run = (c: Cmd | undefined) => { if (!c) return; onClose(); c.run() }
  return (
    <Dialog onClose={onClose} label="Command palette">
      <div className="flex items-center gap-2 border-b border-line px-4">
        <Search className="size-4 text-fg-3" aria-hidden />
        <input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search titles, matches, cases, or type a command"
          className="h-12 flex-1 bg-transparent text-body outline-none placeholder:text-fg-3" role="combobox" aria-expanded aria-controls="palette-list" aria-activedescendant={list[sel] ? `cmd-${sel}` : undefined}
          onKeyDown={(e) => {
            if (e.key === 'ArrowDown') { e.preventDefault(); setSel((s) => Math.min(s + 1, list.length - 1)) }
            if (e.key === 'ArrowUp') { e.preventDefault(); setSel((s) => Math.max(s - 1, 0)) }
            if (e.key === 'Enter') run(list[sel])
          }} />
        <Kbd>esc</Kbd>
      </div>
      <ul id="palette-list" role="listbox" className="max-h-[50vh] overflow-y-auto p-1.5">
        {list.length === 0 ? <li className="px-3 py-6 text-small text-fg-3">Nothing matches “{q}”.</li> : null}
        {list.map((c, i) => (
          <li key={c.group + c.id} id={`cmd-${i}`} role="option" aria-selected={i === sel} onMouseMove={() => setSel(i)} onClick={() => run(c)}
            className={cx('flex h-9 cursor-pointer items-center gap-3 rounded-ctl px-3 text-body', i === sel ? 'bg-hover text-fg' : 'text-fg-2')}>
            <span className="w-16 shrink-0 text-cap text-fg-3">{c.group}</span>
            <span className="flex-1 truncate">{c.label}</span>
            {c.hint ? <span className="font-mono text-cap text-fg-3">{c.hint}</span> : null}
          </li>
        ))}
      </ul>
    </Dialog>
  )
}

function HelpSheet({ pro, onClose }: { pro: boolean; onClose: () => void }) {
  const rows: [string, string][] = [
    ['⌘K', 'Search and commands'], ['⌘\\', 'Collapse sidebar'], ['G then H/M/L/C/S', 'Go to Home, Matches, Library, Cases, Scans'],
    ['J / K', 'Next / previous match'], ['C', 'Confirm'], ['D', 'Dismiss'], ['A', 'Take action'], ['X', 'Select row (Matches)'], ['?', 'This sheet'],
  ]
  return (
    <Dialog onClose={onClose} label="Keyboard shortcuts" className="w-[min(440px,calc(100vw-32px))]">
      <div className="flex flex-col gap-4 p-5">
        <h2 className="text-heading font-semibold">Keyboard shortcuts</h2>
        {!pro ? <p className="text-small text-fg-3">They work in Guided view too; Pro view shows them on buttons.</p> : null}
        <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-2 text-small">
          {rows.map(([k, v]) => <div key={k} className="contents"><dt><Kbd>{k}</Kbd></dt><dd className="text-fg-2">{v}</dd></div>)}
        </dl>
        <form method="dialog" className="flex justify-end"><Button>Close</Button></form>
      </div>
    </Dialog>
  )
}

export { Dialog }
