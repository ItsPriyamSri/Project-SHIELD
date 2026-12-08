import { createContext, useCallback, useContext, useEffect, useRef, useState, type ButtonHTMLAttributes, type ReactNode } from 'react'
import { CheckCircle2, CircleDot, Globe, Lock, Send, ShieldAlert, XCircle, CirclePlay, Send as Telegram, AlertCircle, X, RotateCw } from 'lucide-react'
import type { Evidence } from '@shield/shared'
import { EVIDENCE_LABEL } from '../lib/words'

const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(' ')
export { cx }

// ---- Button ----
type BtnProps = ButtonHTMLAttributes<HTMLButtonElement> & { variant?: 'primary' | 'secondary' | 'ghost' | 'danger'; size?: 'sm' | 'md'; loading?: boolean; kbd?: string }
export function Button({ variant = 'secondary', size = 'md', loading, kbd, className, children, disabled, ...p }: BtnProps) {
  return (
    <button
      {...p}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={cx(
        'inline-flex items-center justify-center gap-2 rounded-ctl font-medium whitespace-nowrap select-none transition-[background-color,border-color,color,transform] duration-150 ease-out active:translate-y-px disabled:opacity-45 disabled:pointer-events-none',
        size === 'sm' ? 'h-7 px-2.5 text-small' : 'h-8 px-3 text-body',
        variant === 'primary' && 'bg-fg text-canvas hover:bg-white',
        variant === 'secondary' && 'bg-elevated text-fg border border-line-2 hover:border-line-3 hover:bg-hover',
        variant === 'ghost' && 'text-fg-2 hover:text-fg hover:bg-hover',
        variant === 'danger' && 'bg-live-subtle text-live-text border border-live/40 hover:border-live',
        className,
      )}
    >
      {loading ? <RotateCw className="size-3.5 animate-spin" aria-hidden /> : null}
      {children}
      {kbd ? <Kbd className={variant === 'primary' ? 'bg-canvas/10 text-canvas/70 border-canvas/15' : undefined}>{kbd}</Kbd> : null}
    </button>
  )
}

export function Kbd({ children, className }: { children: ReactNode; className?: string }) {
  return <kbd className={cx('ml-0.5 inline-flex h-4.5 min-w-4.5 items-center justify-center rounded-[4px] border border-line-2 px-1 font-mono text-[11px] leading-none text-fg-3', className)}>{children}</kbd>
}

// ---- Fingerprint chip (DESIGN §5.1): four blocks from the fingerprint hash ----
const CHIP = ['#E54D2E', '#FFC53D', '#46A758', '#12A594', '#7CE2FE', '#3E63DD', '#AB4ABA', '#D6409F']
export function FingerprintChip({ hash, size = 'sm' }: { hash: string | null | undefined; size?: 'sm' | 'lg' }) {
  const h = hash ?? ''
  const idx = h ? [0, 1, 2, 3].map((i) => parseInt(h.slice(i * 2, i * 2 + 2) || '0', 16) % 8) : null
  const w = size === 'lg' ? 18 : 12
  const ht = size === 'lg' ? 6 : 4
  return (
    <span className="inline-flex shrink-0 gap-px" aria-hidden title={h ? `Fingerprint ${h.slice(0, 8)}` : 'No fingerprint yet'}>
      {[0, 1, 2, 3].map((i) => (
        <span key={i} style={{ width: w, height: ht, background: idx ? CHIP[idx[i]!] : 'var(--color-line-2)' }} className="rounded-[1px]" />
      ))}
    </span>
  )
}

// ---- Evidence meter (DESIGN §5.2): monochrome, strength not urgency ----
export function EvidenceMeter({ level, showLabel }: { level: Evidence; showLabel?: boolean }) {
  const n = { L1: 1, L2: 2, L3: 3 }[level]
  return (
    <span className="inline-flex items-center gap-1.5" title={EVIDENCE_LABEL[level]}>
      <span className="inline-flex items-end gap-[2px]" role="img" aria-label={`Evidence: ${EVIDENCE_LABEL[level]}`}>
        {[1, 2, 3].map((i) => (
          <span key={i} className={cx('w-[3px] rounded-[1px]', i <= n ? 'bg-fg' : 'bg-line-3')} style={{ height: 4 + i * 3 }} />
        ))}
      </span>
      {showLabel ? <span className="text-cap text-fg-2">{EVIDENCE_LABEL[level]}</span> : null}
    </span>
  )
}

// ---- Status pill (DESIGN §5.5): dot + label, never colour alone ----
const STATUS: Record<string, { label: string; dot: string; text: string }> = {
  new: { label: 'Unverified', dot: 'bg-review', text: 'text-review-text' },
  confirmed: { label: 'Confirmed', dot: 'bg-fg-2', text: 'text-fg' },
  actioned: { label: 'Notice sent', dot: 'bg-accent', text: 'text-accent-text' },
  sent: { label: 'Notice sent', dot: 'bg-accent', text: 'text-accent-text' },
  removed: { label: 'Removed', dot: 'bg-ok', text: 'text-ok-text' },
  still_live: { label: 'Still live', dot: 'bg-live', text: 'text-live-text' },
  reappeared: { label: 'Reappeared', dot: 'bg-live', text: 'text-live-text' },
  dismissed: { label: 'Dismissed', dot: 'bg-fg-4', text: 'text-fg-3' },
  ready: { label: 'Ready', dot: 'bg-ok', text: 'text-fg-2' },
  failed: { label: 'Failed', dot: 'bg-live', text: 'text-live-text' },
  pending: { label: 'Queued', dot: 'bg-fg-4', text: 'text-fg-3' },
  processing: { label: 'Processing', dot: 'bg-accent', text: 'text-accent-text' },
  running: { label: 'Scanning', dot: 'bg-accent animate-pulse', text: 'text-accent-text' },
  done: { label: 'Finished', dot: 'bg-ok', text: 'text-fg-2' },
}
export function StatusPill({ status, label }: { status: string; label?: string }) {
  const s = STATUS[status] ?? { label: status, dot: 'bg-fg-4', text: 'text-fg-2' }
  return (
    <span className={cx('inline-flex items-center gap-1.5 text-cap font-medium whitespace-nowrap', s.text)}>
      <span className={cx('size-1.5 rounded-full', s.dot)} aria-hidden />
      {label ?? s.label}
    </span>
  )
}

export function PlatformIcon({ platform, className = 'size-4' }: { platform: string; className?: string }) {
  const I = platform === 'youtube' ? CirclePlay : platform === 'telegram' ? Telegram : Globe
  return <I className={cx(className, 'shrink-0 text-fg-2')} aria-label={platform} strokeWidth={1.5} />
}

export function LocalBadge({ children = 'Stored in this browser' }: { children?: ReactNode }) {
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-local-subtle px-2 py-0.5 text-cap font-medium text-local-text">
      <Lock className="size-3" aria-hidden strokeWidth={2} /> {children}
    </span>
  )
}

export function SuggestedTag() {
  return <span className="rounded-[4px] border border-line-2 px-1 py-px text-[11px] font-medium text-fg-3" title="Suggested by the optional AI helper, not measured">Suggested</span>
}

export function Skeleton({ className }: { className?: string }) {
  return <div className={cx('skeleton', className)} aria-hidden />
}

export function Empty({ icon: Icon = CircleDot, title, children, action }: { icon?: typeof CircleDot; title: string; children?: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-start gap-3 px-1 py-12 max-w-[52ch]">
      <Icon className="size-5 text-fg-3" strokeWidth={1.5} aria-hidden />
      <h2 className="text-heading font-semibold">{title}</h2>
      {children ? <div className="text-fg-2">{children}</div> : null}
      {action}
    </div>
  )
}

export function ErrorNote({ error, onRetry }: { error: unknown; onRetry?: () => void }) {
  return (
    <div role="alert" className="flex items-center gap-3 rounded-card border border-live/30 bg-live-subtle/50 px-4 py-3 text-small text-live-text">
      <AlertCircle className="size-4 shrink-0" aria-hidden />
      <span className="flex-1">{error instanceof Error ? error.message : 'Something went wrong.'}</span>
      {onRetry ? <Button size="sm" variant="ghost" onClick={onRetry}>Retry</Button> : null}
    </div>
  )
}

export const StatusIcon = { ok: CheckCircle2, live: XCircle, sent: Send, alert: ShieldAlert }

// ---- Toasts with undo ----
type Toast = { id: number; text: string; undo?: () => void; tone?: 'info' | 'error' }
const ToastCtx = createContext<(t: Omit<Toast, 'id'>) => void>(() => {})
export const useToast = () => useContext(ToastCtx)

export function ToastHost({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([])
  const nextId = useRef(1)
  const push = useCallback((t: Omit<Toast, 'id'>) => {
    const id = nextId.current++
    setToasts((all) => [...all.slice(-2), { ...t, id }])
  }, [])
  const close = useCallback((id: number) => setToasts((a) => a.filter((x) => x.id !== id)), [])
  return (
    <ToastCtx.Provider value={push}>
      {children}
      <div aria-live="polite" className="pointer-events-none fixed bottom-5 left-1/2 z-50 flex -translate-x-1/2 flex-col items-center gap-2">
        {toasts.map((t) => <ToastItem key={t.id} t={t} onClose={() => close(t.id)} />)}
      </div>
    </ToastCtx.Provider>
  )
}

function ToastItem({ t, onClose }: { t: Toast; onClose: () => void }) {
  const [paused, setPaused] = useState(false)
  useEffect(() => {
    if (paused) return
    const timer = setTimeout(onClose, t.undo ? 6000 : 4000)
    return () => clearTimeout(timer)
  }, [paused, onClose, t.undo])
  return (
    <div className="pop pointer-events-auto flex items-center gap-3 py-2 pl-4 pr-2 text-small animate-[rise_200ms_var(--ease-out)]" role={t.tone === 'error' ? 'alert' : 'status'}
      onMouseEnter={() => setPaused(true)} onMouseLeave={() => setPaused(false)} onFocus={() => setPaused(true)} onBlur={() => setPaused(false)}>
      <span className={t.tone === 'error' ? 'text-live-text' : 'text-fg'}>{t.text}</span>
      {t.undo ? <Button size="sm" variant="ghost" className="text-accent-text" onClick={() => { t.undo!(); onClose() }}>Undo</Button> : null}
      <button className="rounded p-1 text-fg-3 hover:text-fg" aria-label="Dismiss" onClick={onClose}><X className="size-3.5" /></button>
    </div>
  )
}

/** Single-letter shortcuts are on unless turned off in Settings (WCAG 2.1.4). */
export const singleKeysOn = () => localStorage.getItem('shield.singleKeys') !== 'off'

/** Keyboard shortcut hook; ignores keys typed into fields. */
export function useKeys(map: Record<string, (e: KeyboardEvent) => void>, enabled = true) {
  const ref = useRef(map)
  ref.current = map
  useEffect(() => {
    if (!enabled) return
    const on = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement
      if (t.closest('input, textarea, select, [contenteditable="true"]')) return
      const mod = e.metaKey || e.ctrlKey
      if (!mod && !singleKeysOn()) return
      const key = `${mod ? 'mod+' : ''}${e.key.toLowerCase()}`
      const fn = ref.current[key]
      if (fn) { e.preventDefault(); fn(e) }
    }
    window.addEventListener('keydown', on)
    return () => window.removeEventListener('keydown', on)
  }, [enabled])
}

export function Field({ label, hint, children }: { label: string; hint?: ReactNode; children: ReactNode }) {
  return (
    <label className="flex flex-col gap-1.5">
      <span className="text-cap font-medium text-fg-2">{label}</span>
      {children}
      {hint ? <span className="text-cap text-fg-3">{hint}</span> : null}
    </label>
  )
}

export const inputCls = 'h-8 rounded-ctl border border-line-2 bg-surface px-2.5 text-body text-fg placeholder:text-fg-3 hover:border-line-3 focus:border-accent focus:outline-none transition-colors'

export function Toggle({ checked, onChange, label, disabled }: { checked: boolean; onChange: (v: boolean) => void; label: string; disabled?: boolean }) {
  return (
    <button role="switch" aria-checked={checked} aria-label={label} disabled={disabled} onClick={() => onChange(!checked)}
      className={cx('relative h-5 w-9 shrink-0 rounded-full border transition-colors disabled:opacity-45', checked ? 'border-accent bg-accent' : 'border-line-3 bg-hover')}>
      <span className={cx('absolute top-0.5 size-3.5 rounded-full bg-fg transition-transform duration-150 ease-out', checked ? 'translate-x-4.5' : 'translate-x-0.5')} />
    </button>
  )
}

export function Segmented<T extends string>({ value, options, onChange, label }: { value: T; options: { value: T; label: ReactNode }[]; onChange: (v: T) => void; label: string }) {
  return (
    <div role="radiogroup" aria-label={label} className="inline-flex max-w-full overflow-x-auto [scrollbar-width:none] rounded-ctl border border-line-2 bg-surface p-0.5">
      {options.map((o) => (
        <button key={o.value} role="radio" aria-checked={value === o.value} onClick={() => onChange(o.value)}
          className={cx('h-6 shrink-0 whitespace-nowrap rounded-[4px] px-2.5 text-small transition-colors', value === o.value ? 'bg-active text-fg' : 'text-fg-3 hover:text-fg')}>
          {o.label}
        </button>
      ))}
    </div>
  )
}
