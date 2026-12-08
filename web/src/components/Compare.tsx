import { useEffect, useRef, useState } from 'react'
import { ImageOff } from 'lucide-react'
import type { Scores } from '@shield/shared'
import { frameSrc, type Pair } from '../api'
import { timecode } from '../lib/format'
import { Segmented, cx } from './ui'

type Mode = 'side' | 'slider' | 'onion' | 'diff'

function Frame({ src, alt, className, style }: { src: string; alt: string; className?: string; style?: React.CSSProperties }) {
  const [broken, setBroken] = useState(false)
  useEffect(() => setBroken(false), [src])
  if (broken) {
    return (
      <div className={cx('flex flex-col items-center justify-center gap-2 bg-surface text-cap text-fg-3', className)} style={style}>
        <ImageOff className="size-5" strokeWidth={1.5} aria-hidden /> Frame not available
      </div>
    )
  }
  return <img src={frameSrc(src)} alt={alt} className={cx('block object-contain bg-black', className)} style={style} onError={() => setBroken(true)} draggable={false} />
}

/** Where the original sits inside the copy, for images matched on a 2x2 tile. */
function TileBox({ tile }: { tile: number }) {
  if (tile < 0) return null
  const x = tile % 2 ? '50%' : '0%'
  const y = tile > 1 ? '50%' : '0%'
  return (
    <span className="pointer-events-none absolute border-2 border-accent shadow-[0_0_0_9999px_rgba(0,0,0,0.35)]" style={{ left: x, top: y, width: '50%', height: '50%' }}>
      <span className="absolute -top-6 left-0 rounded-[4px] bg-accent px-1.5 py-0.5 text-[11px] font-medium text-canvas">Your original is here</span>
    </span>
  )
}

/**
 * Compare view (DESIGN §5.4). Four modes over one matched frame pair; pair thumbnails jump between matched moments.
 * Video candidates are sampled frames (we never download whole videos), so each pair is a still from both sides.
 */
export function CompareView({ pairs, kind, scores, durationS, large }: { pairs: Pair[]; kind: 'video' | 'image'; scores: Scores; durationS: number | null; large?: boolean }) {
  const [mode, setMode] = useState<Mode>('side')
  const [i, setI] = useState(0)
  const [split, setSplit] = useState(50)
  const [opacity, setOpacity] = useState(50)
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => setI(0), [pairs])
  const p = pairs[Math.min(i, pairs.length - 1)]

  if (!p) {
    return (
      <div className="flex aspect-video items-center justify-center rounded-card border border-dashed border-line-2 text-small text-fg-3">
        No picture match: this one was found by its title only.
      </div>
    )
  }

  const drag = (e: React.PointerEvent) => {
    const r = box.current!.getBoundingClientRect()
    setSplit(Math.max(0, Math.min(100, ((e.clientX - r.left) / r.width) * 100)))
  }

  const label = (side: string, pos: number) => (
    <span className="absolute left-2 top-2 rounded-[4px] bg-canvas/80 px-1.5 py-0.5 text-[11px] font-medium text-fg-2 backdrop-blur-sm">
      {side}{kind === 'video' ? <span className="ml-1.5 font-mono num text-fg-3">{timecode(pos)}</span> : null}
    </span>
  )

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center justify-between gap-3">
        <Segmented<Mode> label="Compare mode" value={mode} onChange={setMode}
          options={[{ value: 'side', label: 'Side by side' }, { value: 'slider', label: 'Slider' }, { value: 'onion', label: 'Onion skin' }, { value: 'diff', label: 'Difference' }]} />
        <span className="text-cap text-fg-3 num">{kind === 'video' ? 'This frame' : 'Similarity'} <span className="font-mono text-fg">{p.similarity.toFixed(2)}</span></span>
      </div>

      {mode === 'side' ? (
        <div className="grid grid-cols-2 gap-2">
          <div className="relative overflow-hidden rounded-card border border-line">
            <Frame src={p.assetFrame} alt="Your original" className={cx('w-full', large ? 'aspect-video' : 'aspect-video')} />
            {label('Yours', p.assetPos)}
          </div>
          <div className="relative overflow-hidden rounded-card border border-line">
            <div className="relative">
              <Frame src={p.candidateFrame} alt="The copy" className="w-full aspect-video" />
              {kind === 'image' ? <TileBox tile={p.tile} /> : null}
            </div>
            {label('Copy', p.candidatePos)}
          </div>
        </div>
      ) : (
        <div ref={box} className="relative aspect-video select-none overflow-hidden rounded-card border border-line bg-black"
          onPointerDown={mode === 'slider' ? (e) => { e.currentTarget.setPointerCapture(e.pointerId); drag(e) } : undefined}
          onPointerMove={mode === 'slider' ? (e) => e.buttons && drag(e) : undefined}
          style={{ cursor: mode === 'slider' ? 'ew-resize' : undefined, touchAction: 'none' }}>
          <Frame src={p.assetFrame} alt="Your original" className="absolute inset-0 size-full" />
          <Frame src={p.candidateFrame} alt="The copy" className="absolute inset-0 size-full"
            style={mode === 'slider' ? { clipPath: `inset(0 0 0 ${split}%)` } : mode === 'onion' ? { opacity: opacity / 100 } : { mixBlendMode: 'difference' }} />
          {mode === 'slider' ? (
            <>
              <span className="absolute inset-y-0 w-px bg-fg" style={{ left: `${split}%` }} aria-hidden />
              <input type="range" min={0} max={100} value={split} onChange={(e) => setSplit(+e.target.value)} aria-label="Slider position" className="sr-only" />
            </>
          ) : null}
          {label(mode === 'diff' ? 'Difference: bright = changed' : 'Yours  ·  Copy', p.assetPos)}
        </div>
      )}
      {mode === 'onion' ? (
        <label className="flex items-center gap-3 text-cap text-fg-3">Copy opacity
          <input type="range" min={0} max={100} value={opacity} onChange={(e) => setOpacity(+e.target.value)} className="flex-1 accent-[var(--color-accent)]" />
        </label>
      ) : null}

      {kind === 'video' && scores.alignedSeconds ? <AlignmentStrip pairs={pairs} scores={scores} durationS={durationS} active={i} onPick={setI} /> : null}

      {pairs.length > 1 ? (
        <div className="flex gap-1.5 overflow-x-auto pb-1" role="listbox" aria-label="Matched frame pairs">
          {pairs.map((x, j) => (
            <button key={j} role="option" aria-selected={j === i} onClick={() => setI(j)}
              className={cx('relative shrink-0 overflow-hidden rounded-[4px] border transition-colors', j === i ? 'border-accent' : 'border-line hover:border-line-3')}>
              <img src={frameSrc(x.candidateFrame)} alt="" className="h-10 w-16 object-cover bg-black" />
              {kind === 'video' ? <span className="absolute bottom-0 right-0 bg-canvas/80 px-1 font-mono text-[10px] num text-fg-2">{timecode(x.assetPos)}</span> : null}
            </button>
          ))}
        </div>
      ) : null}
    </div>
  )
}

/**
 * Alignment strip: your video's timeline above the copy's sampled timeline. The matched run is filled on both,
 * and each matched pair is joined by a hairline, so trims and inserts show up as slanted or missing joins.
 */
export function AlignmentStrip({ pairs, scores, durationS, active, onPick }: { pairs: Pair[]; scores: Scores; durationS: number | null; active?: number; onPick?: (i: number) => void }) {
  const aligned = (scores.alignedSeconds ?? 0) * 1000
  const offset = scores.offsetMs ?? 0
  const maxA = Math.max((durationS ?? 0) * 1000, ...pairs.map((p) => p.assetPos)) || 1
  const minC = Math.min(...pairs.map((p) => p.candidatePos))
  const maxC = Math.max(minC + aligned, ...pairs.map((p) => p.candidatePos)) * 1.08 || 1
  const runA = [minC + offset, minC + offset + aligned]
  const runC = [minC, minC + aligned]
  const X = (v: number, max: number) => `${(v / max) * 100}%`
  return (
    <figure className="flex flex-col gap-1.5">
      <div className="relative h-14">
        <div className="absolute inset-x-0 top-1 h-2 rounded-full bg-hover">
          <div className="absolute inset-y-0 rounded-full bg-fg" style={{ left: X(runA[0]!, maxA), width: X(runA[1]! - runA[0]!, maxA) }} />
        </div>
        <svg className="absolute inset-x-0 top-3 h-8 w-full overflow-visible" preserveAspectRatio="none" aria-hidden>
          {pairs.map((p, j) => (
            <line key={j} x1={X(p.assetPos, maxA)} x2={X(p.candidatePos, maxC)} y1="0" y2="100%"
              stroke={j === active ? 'var(--color-accent)' : 'var(--color-line-3)'} strokeWidth={j === active ? 1.5 : 1} vectorEffect="non-scaling-stroke" />
          ))}
        </svg>
        <div className="absolute inset-x-0 bottom-1 h-2 rounded-full bg-hover">
          <div className="absolute inset-y-0 rounded-full bg-fg-2" style={{ left: X(runC[0]!, maxC), width: X(runC[1]! - runC[0]!, maxC) }} />
          {onPick ? pairs.map((p, j) => (
            <button key={j} onClick={() => onPick(j)} aria-label={`Jump to matched moment ${timecode(p.assetPos)}`}
              className={cx('absolute top-1/2 size-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-canvas', j === active ? 'bg-accent' : 'bg-fg')}
              style={{ left: X(p.candidatePos, maxC) }} />
          )) : null}
        </div>
      </div>
      <figcaption className="flex justify-between text-cap text-fg-3 num">
        <span>Yours · {timecode(runA[0]!)}–{timecode(runA[1]!)} of {timecode(maxA)}</span>
        <span className="text-fg-2"><span className="num font-medium text-fg">{Math.round(scores.alignedSeconds ?? 0)} s</span> in the same order</span>
        <span>Copy sample</span>
      </figcaption>
    </figure>
  )
}
