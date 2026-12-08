import { useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { Upload, FolderPlus, FolderInput, Film, ImageIcon } from 'lucide-react'
import { useQueryClient } from '@tanstack/react-query'
import { api, uploadFile, useAssets, useCollections, type Asset } from '../api'
import { useCtx } from '../lib/ctx'
import { ago, bytes, plural } from '../lib/format'
import { PageHeader, Dialog, ScanButton } from '../components/Shell'
import { Button, Empty, ErrorNote, Field, FingerprintChip, Skeleton, StatusPill, inputCls, useToast, cx } from '../components/ui'

const ACCEPT = 'video/mp4,video/quicktime,video/webm,video/x-matroska,image/jpeg,image/png,image/webp'

export default function Library() {
  const { me, w } = useCtx()
  const [params, setParams] = useSearchParams()
  const assets = useAssets()
  const cols = useCollections()
  const [newCol, setNewCol] = useState(false)
  const [importing, setImporting] = useState(false)
  const uploading = params.get('upload') === '1'
  const closeUpload = () => setParams((p) => { p.delete('upload'); return p }, { replace: true })

  const groups = useMemo(() => {
    const list = assets.data ?? []
    const out: { id: string | null; title: string; items: Asset[] }[] = (cols.data ?? []).map((c) => ({ id: c.id, title: c.title, items: [] }))
    const loose: Asset[] = []
    for (const a of list) {
      const g = a.collection_id ? out.find((o) => o.id === a.collection_id) : null
      if (g) g.items.push(a)
      else loose.push(a)
    }
    for (const g of out) g.items.sort((a, b) => (a.position ?? 1e9) - (b.position ?? 1e9) || a.title.localeCompare(b.title))
    return [...out, ...(loose.length ? [{ id: null, title: out.length ? `Not in a ${w.group}` : '', items: loose }] : [])]
  }, [assets.data, cols.data, w.group])

  const total = assets.data?.length ?? 0
  const ready = assets.data?.filter((a) => a.fp_status === 'ready').length ?? 0

  return (
    <>
      <PageHeader title="Library" sub={total ? `${plural(total, w.asset, w.assets)} · ${ready} fingerprinted` : undefined}>
        {w.mode !== 'creator' ? <Button variant="ghost" onClick={() => setNewCol(true)}><FolderPlus className="size-4" aria-hidden />New {w.group}</Button> : null}
        {me.instance.selfHosted ? <Button variant="ghost" onClick={() => setImporting(true)}><FolderInput className="size-4" aria-hidden />Import folder</Button> : null}
        <Button onClick={() => setParams({ upload: '1' })}><Upload className="size-4" aria-hidden />Upload</Button>
        {ready ? <ScanButton /> : null}
      </PageHeader>
      <div className="flex flex-col gap-8 px-6 py-6">
        {assets.isError ? <ErrorNote error={assets.error} onRetry={() => assets.refetch()} /> : null}
        {assets.isPending ? <div className="flex flex-col gap-2">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-10" />)}</div> : null}
        {assets.data && !total ? (
          <Empty icon={Upload} title={`Add your first ${w.asset}`} action={<Button variant="primary" onClick={() => setParams({ upload: '1' })}>Upload originals</Button>}>
            Upload the original video or photo. Shield fingerprints it so it can prove a copy is yours, even when it’s cropped, re-encoded or mirrored.
          </Empty>
        ) : null}
        {groups.filter((g) => g.items.length || g.id).map((g) => (
          <section key={g.id ?? 'loose'} aria-label={g.title || 'All items'} className="flex flex-col gap-2">
            {g.title ? <h2 className="flex items-baseline gap-2 text-small font-medium text-fg-2">{g.title} <span className="num text-fg-3">{g.items.length}</span></h2> : null}
            {g.items.length ? <AssetTable items={g.items} numbered={w.mode === 'course' && Boolean(g.id)} /> : <p className="text-small text-fg-3">Empty. Upload into this {w.group} to add {w.assets}.</p>}
          </section>
        ))}
      </div>
      {uploading ? <UploadDialog onClose={closeUpload} /> : null}
      {newCol ? <NewCollection onClose={() => setNewCol(false)} /> : null}
      {importing ? <ImportDialog onClose={() => setImporting(false)} /> : null}
    </>
  )
}

function AssetTable({ items, numbered }: { items: Asset[]; numbered: boolean }) {
  return (
    <div className="overflow-x-auto rounded-card border border-line">
      <table className="w-full min-w-[640px] text-small">
        <thead className="text-left text-cap text-fg-3">
          <tr className="border-b border-line">
            <th className="px-3 py-2 font-medium">Title</th>
            <th className="px-3 py-2 font-medium">Fingerprint</th>
            <th className="px-3 py-2 text-right font-medium">Open matches</th>
            <th className="px-3 py-2 font-medium">Last scan</th>
            <th className="px-3 py-2 text-right font-medium">Size</th>
          </tr>
        </thead>
        <tbody>
          {items.map((a) => (
            <tr key={a.id} className="row border-b border-line last:border-0 hover:bg-hover">
              <td className="px-3">
                <Link to={`/library/${a.id}`} className="flex min-w-0 items-center gap-2.5 font-medium hover:text-accent-text">
                  {numbered && a.position != null ? <span className="w-6 text-right font-mono text-fg-3 num">{a.position}</span> : null}
                  {a.kind === 'video' ? <Film className="size-3.5 shrink-0 text-fg-3" aria-label="Video" /> : <ImageIcon className="size-3.5 shrink-0 text-fg-3" aria-label="Image" />}
                  <span className="truncate">{a.title}</span>
                </Link>
              </td>
              <td className="px-3"><FpCell a={a} /></td>
              <td className="px-3 text-right num">{a.open_matches ? <Link className="text-accent-text hover:underline" to={`/matches?asset_id=${a.id}`}>{a.open_matches}</Link> : <span className="text-fg-3">0</span>}</td>
              <td className="px-3 text-fg-2">{ago(a.last_scan_at)}</td>
              <td className="px-3 text-right text-fg-3 num">{bytes(a.size_bytes)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

function FpCell({ a }: { a: Asset }) {
  if (a.fp_status === 'ready') return <span className="inline-flex items-center gap-2"><FingerprintChip hash={a.fp_hash} /><span className="text-fg-2">Ready</span></span>
  if (a.fp_status === 'failed') return <span title={a.fp_error ?? undefined}><StatusPill status="failed" label="Couldn’t read file" /></span>
  const pct = a.fp_chunks ? Math.round((a.fp_chunks_done / a.fp_chunks) * 100) : 0
  return (
    <span className="inline-flex items-center gap-2" role="status">
      <span className="h-1 w-16 overflow-hidden rounded-full bg-hover"><span className="block h-full bg-accent transition-[width] duration-300" style={{ width: `${Math.max(pct, 4)}%` }} /></span>
      <span className="text-fg-3 num">{a.fp_status === 'pending' ? 'Queued' : `${pct}%`}</span>
    </span>
  )
}

type Row = { file: File; title: string; progress: number; state: 'waiting' | 'uploading' | 'done' | 'error'; error?: string }

function UploadDialog({ onClose }: { onClose: () => void }) {
  const { w } = useCtx()
  const cols = useCollections()
  const qc = useQueryClient()
  const toast = useToast()
  const [rows, setRows] = useState<Row[]>([])
  const [picked, setCollection] = useState<string | null>(null)
  // Course mode with a single course: default uploads into it instead of "None".
  const collection = picked ?? (w.mode === 'course' && cols.data?.length === 1 ? cols.data[0]!.id : '')
  const [attest, setAttest] = useState(false)
  const [busy, setBusy] = useState(false)
  const patch = (i: number, p: Partial<Row>) => setRows((r) => r.map((x, j) => (j === i ? { ...x, ...p } : x)))

  const add = (files: FileList | null) => {
    if (!files) return
    setRows((r) => [...r, ...[...files].map((f) => ({ file: f, title: f.name.replace(/\.[^.]+$/, '').replace(/[._-]+/g, ' ').trim(), progress: 0, state: 'waiting' as const }))])
  }

  const start = async () => {
    setBusy(true)
    const base = (cols.data?.find((c) => c.id === collection)?.asset_count ?? 0) + 1
    let ok = 0
    for (const [i, r] of rows.entries()) {
      if (r.state === 'done') continue
      patch(i, { state: 'uploading', error: undefined })
      try {
        await uploadFile(r.file, { title: r.title || r.file.name, collection_id: collection || null, position: collection ? base + i : null }, (p) => patch(i, { progress: p }))
        patch(i, { state: 'done', progress: 1 })
        ok++
      } catch (e) { patch(i, { state: 'error', error: (e as Error).message }) }
    }
    setBusy(false)
    void qc.invalidateQueries({ queryKey: ['assets'] })
    void qc.invalidateQueries({ queryKey: ['collections'] })
    if (ok) toast({ text: `${plural(ok, 'file')} uploaded. Fingerprinting has started.` })
    if (ok === rows.filter((r) => r.state !== 'done').length) onClose()
  }

  return (
    <Dialog onClose={onClose} label="Upload originals" className="w-[min(680px,calc(100vw-32px))]">
      <div className="flex flex-col gap-5 p-6">
        <div className="flex flex-col gap-1">
          <h2 className="text-title font-semibold">Upload originals</h2>
          <p className="text-small text-fg-2">Videos (MP4, MOV, WebM, MKV) and photos up to 50 MB (JPEG, PNG, WebP).</p>
        </div>
        <label className={cx('flex cursor-pointer flex-col items-center gap-2 rounded-card border border-dashed border-line-3 px-6 py-8 text-center hover:border-accent hover:bg-elevated', busy && 'pointer-events-none opacity-60')}
          onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); add(e.dataTransfer.files) }}>
          <Upload className="size-5 text-fg-3" aria-hidden />
          <span className="font-medium">Drop files here or choose them</span>
          <input type="file" multiple accept={ACCEPT} className="sr-only" onChange={(e) => add(e.target.files)} />
        </label>
        {rows.length ? (
          <ul className="flex max-h-60 flex-col gap-1.5 overflow-y-auto">
            {rows.map((r, i) => (
              <li key={i} className="flex flex-col gap-1">
                <div className="flex items-center gap-2">
                  <input aria-label={`Title for ${r.file.name}`} value={r.title} disabled={r.state !== 'waiting' && r.state !== 'error'} onChange={(e) => patch(i, { title: e.target.value })} className={cx(inputCls, 'flex-1')} />
                  <span className="w-16 text-right text-cap text-fg-3 num">{bytes(r.file.size)}</span>
                  {r.state === 'waiting' ? <Button size="sm" variant="ghost" aria-label={`Remove ${r.file.name}`} onClick={() => setRows((x) => x.filter((_, j) => j !== i))}>Remove</Button> : null}
                  {r.state === 'done' ? <StatusPill status="ready" label="Done" /> : null}
                </div>
                {r.state === 'uploading' ? <div className="h-1 overflow-hidden rounded-full bg-hover" role="progressbar" aria-valuenow={Math.round(r.progress * 100)} aria-valuemin={0} aria-valuemax={100} aria-label={`Uploading ${r.file.name}`}><div className="h-full bg-accent transition-[width]" style={{ width: `${r.progress * 100}%` }} /></div> : null}
                {r.error ? <p role="alert" className="text-cap text-live-text">{r.error}</p> : null}
              </li>
            ))}
          </ul>
        ) : null}
        {w.mode !== 'creator' && cols.data?.length ? (
          <Field label={`Add to ${w.group}`} hint={w.mode === 'course' ? 'Lessons are numbered in the order listed.' : undefined}>
            <select value={collection} onChange={(e) => setCollection(e.target.value)} className={inputCls}>
              <option value="">None</option>
              {cols.data.map((c) => <option key={c.id} value={c.id}>{c.title}</option>)}
            </select>
          </Field>
        ) : null}
        <label className="flex items-start gap-2.5 text-small">
          <input type="checkbox" checked={attest} onChange={(e) => setAttest(e.target.checked)} className="mt-0.5 size-4 accent-[var(--color-accent)]" />
          <span>I own these files or am authorised to act for the owner. Shield will use them to find copies and draft notices.</span>
        </label>
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={onClose} disabled={busy}>Cancel</Button>
          <Button variant="primary" disabled={!attest || !rows.some((r) => r.state !== 'done')} loading={busy} onClick={start}>Upload {rows.length ? plural(rows.filter((r) => r.state !== 'done').length, 'file') : ''}</Button>
        </div>
      </div>
    </Dialog>
  )
}

function NewCollection({ onClose }: { onClose: () => void }) {
  const { w } = useCtx()
  const qc = useQueryClient()
  const [title, setTitle] = useState('')
  const [aliases, setAliases] = useState('')
  const [err, setErr] = useState<unknown>(null)
  return (
    <Dialog onClose={onClose} label={`New ${w.group}`} className="w-[min(480px,calc(100vw-32px))]">
      <form className="flex flex-col gap-4 p-6" onSubmit={async (e) => {
        e.preventDefault()
        try {
          await api('/collections', { method: 'POST', json: { kind: w.mode === 'course' ? 'course' : 'series', title, aliases: aliases.split(',').map((s) => s.trim()).filter(Boolean) } })
          void qc.invalidateQueries({ queryKey: ['collections'] })
          onClose()
        } catch (x) { setErr(x) }
      }}>
        <h2 className="text-title font-semibold">New {w.group}</h2>
        <Field label="Name"><input required autoFocus value={title} onChange={(e) => setTitle(e.target.value)} className={inputCls} /></Field>
        <Field label="Other names people use" hint="Comma separated. Used as search words, e.g. a short name or translated title."><input value={aliases} onChange={(e) => setAliases(e.target.value)} className={inputCls} /></Field>
        {err ? <ErrorNote error={err} /> : null}
        <div className="flex justify-end gap-2"><Button type="button" variant="ghost" onClick={onClose}>Cancel</Button><Button type="submit" variant="primary">Create</Button></div>
      </form>
    </Dialog>
  )
}

function ImportDialog({ onClose }: { onClose: () => void }) {
  const qc = useQueryClient()
  const toast = useToast()
  const [path, setPath] = useState('')
  const [attest, setAttest] = useState(false)
  const [err, setErr] = useState<unknown>(null)
  const [busy, setBusy] = useState(false)
  return (
    <Dialog onClose={onClose} label="Import a folder" className="w-[min(520px,calc(100vw-32px))]">
      <form className="flex flex-col gap-4 p-6" onSubmit={async (e) => {
        e.preventDefault(); setBusy(true); setErr(null)
        try {
          const r = await api<{ created: number }>('/assets/import', { method: 'POST', json: { path, ownership_attested: true } })
          void qc.invalidateQueries({ queryKey: ['assets'] })
          toast({ text: `Imported ${plural(r.created, 'file')}` })
          onClose()
        } catch (x) { setErr(x) } finally { setBusy(false) }
      }}>
        <h2 className="text-title font-semibold">Import a folder</h2>
        <p className="text-small text-fg-2">Self-hosted only. Reads files from the server’s import folder; nothing is uploaded over the network.</p>
        <Field label="Folder inside the import directory" hint="For example: season-1"><input required value={path} onChange={(e) => setPath(e.target.value)} className={cx(inputCls, 'font-mono')} /></Field>
        <label className="flex items-start gap-2.5 text-small">
          <input type="checkbox" checked={attest} onChange={(e) => setAttest(e.target.checked)} className="mt-0.5 size-4 accent-[var(--color-accent)]" />
          <span>I own these files or am authorised to act for the owner.</span>
        </label>
        {err ? <ErrorNote error={err} /> : null}
        <div className="flex justify-end gap-2"><Button type="button" variant="ghost" onClick={onClose}>Cancel</Button><Button type="submit" variant="primary" disabled={!attest} loading={busy}>Import</Button></div>
      </form>
    </Dialog>
  )
}
