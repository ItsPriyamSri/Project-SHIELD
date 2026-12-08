import { QueryClient, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type { Me, Scores, MatchStatus, Evidence, CaseStatus } from '@shield/shared'

export class ApiError extends Error {
  status: number
  constructor(status: number, message: string) { super(message); this.status = status }
}

/** Static demo build (ADR-0008): no server; answers come from a recorded snapshot. */
export const DEMO = import.meta.env.VITE_DEMO === '1'

/** Frame stills: served by the API, or shipped as static files in the demo build. */
export const frameSrc = (url: string) => (DEMO ? `${url.replace('/api/frames/', '/demo/frames/')}.jpg` : url)

/** Same-origin JSON fetch. Cookies ride along; the server checks Origin on writes. */
export async function api<T = unknown>(path: string, init: RequestInit & { json?: unknown } = {}): Promise<T> {
  if (DEMO) return (await import('./demo')).demoApi<T>(path, { method: init.method, json: init.json })
  const { json, ...rest } = init
  const res = await fetch(`/api${path}`, {
    credentials: 'same-origin',
    ...rest,
    headers: { ...(json !== undefined ? { 'content-type': 'application/json' } : {}), ...rest.headers },
    body: json !== undefined ? JSON.stringify(json) : rest.body,
  })
  if (res.status === 204) return undefined as T
  const body = await res.json().catch(() => ({}))
  if (!res.ok) throw new ApiError(res.status, (body as { error?: string }).error ?? `Request failed (${res.status})`)
  return body as T
}

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: { staleTime: 10_000, retry: (n, e) => !(e instanceof ApiError && e.status < 500) && n < 2, refetchOnWindowFocus: true },
  },
})

// ---- Types (subset of server responses) ----
export type Asset = {
  id: string; collection_id: string | null; position: number | null; kind: 'video' | 'image'; title: string; aliases: string[]
  year: number | null; size_bytes: number | null; duration_s: number | null; ownership: 'declared' | 'verified'
  fp_status: 'pending' | 'processing' | 'ready' | 'failed'; fp_hash: string | null; fp_chunks: number; fp_chunks_done: number
  fp_error: string | null; last_scan_at: string | null; created_at: string; thumb_pos: number | null; new_matches: number; open_matches: number
}
export type AssetDetail = Asset & { frame_count: number; preview: string[] }
export type Collection = { id: string; kind: 'course' | 'series'; title: string; aliases: string[]; year: number | null; asset_count: number; ready_count: number }
export type Term = { id: string; asset_id: string | null; collection_id: string | null; term: string; source: 'user' | 'llm' | 'tag'; approved: boolean }
export type Match = {
  id: string; asset_id: string; candidate_id: string; source: string; evidence: Evidence; scores: Scores
  context: { credited: boolean | null; licenseHint: string | null; fairUseHint: 'none' | 'commentary' | 'review' | 'news' | 'parody' | 'education' | null; uploader: string | null; reasons: string[] } | null
  status: MatchStatus; created_at: string; asset_title: string; asset_kind: 'video' | 'image'; fp_hash: string | null; duration_s: number | null
  collection_id: string | null; collection_title: string | null; position: number | null; url: string; platform: string; page_title: string | null
}
export type Pair = { assetPos: number; candidatePos: number; mediaUrl: string; similarity: number; tile: number; assetFrame: string; candidateFrame: string }
export type MatchDetail = Match & { page_text: string; pairs: Pair[]; case: { id: string; number: number; status: CaseStatus } | null }
export type ScanCounts = Record<string, { queried?: number; candidates?: number; matches?: number }>
export type Scan = { id: string; trigger: 'manual' | 'schedule'; status: 'running' | 'done' | 'failed'; counts: ScanCounts; errors: Record<string, string>; pending: number; started_at: string; finished_at: string | null; matches?: number }
export type Route = { id: string; label: string; kind: 'form' | 'email'; to: string | null; help: string }
export type Draft = { group: string; match_ids: string[]; urls: string[]; routes: Route[]; notice_text: string }
export type Case = { id: string; number: number; url: string; route: Route; status: CaseStatus; sent_at: string; checked_at: string | null; match_count: number }
export type CaseDetail = Case & { notice_text: string; events: { at: string; kind: string; detail: string }[]; matches: { id: string; evidence: Evidence; status: MatchStatus; asset_title: string; url: string }[] }
export type Allow = { id: string; kind: 'domain' | 'channel' | 'url'; value: string; reason: string | null }

// ---- Queries ----
export const useMe = () => useQuery({ queryKey: ['me'], queryFn: () => api<Me>('/me'), retry: false, staleTime: 60_000 })
export const useAssets = (collectionId?: string) =>
  useQuery({
    queryKey: ['assets', collectionId ?? 'all'],
    queryFn: () => api<Asset[]>(`/assets${collectionId ? `?collection_id=${collectionId}` : ''}`),
    // Poll while any fingerprint is still running.
    refetchInterval: (q) => (q.state.data?.some((a) => a.fp_status === 'pending' || a.fp_status === 'processing') ? 2000 : false),
  })
export const useAsset = (id: string) => useQuery({
  queryKey: ['asset', id], queryFn: () => api<AssetDetail>(`/assets/${id}`),
  refetchInterval: (q) => (q.state.data && ['pending', 'processing'].includes(q.state.data.fp_status) ? 2000 : false),
})
export const useCollections = () => useQuery({ queryKey: ['collections'], queryFn: () => api<Collection[]>('/collections') })
export const useTerms = (p: { asset_id?: string; collection_id?: string }) =>
  useQuery({ queryKey: ['terms', p], queryFn: () => api<Term[]>(`/terms?${new URLSearchParams(p as Record<string, string>)}`) })
export const useMatches = (filter: Record<string, string | undefined> = {}) => {
  const q = new URLSearchParams(Object.entries(filter).filter(([, v]) => v) as [string, string][]).toString()
  return useQuery({ queryKey: ['matches', q], queryFn: () => api<Match[]>(`/matches?${q}`) })
}
export const useMatch = (id: string | null) => useQuery({ queryKey: ['match', id], queryFn: () => api<MatchDetail>(`/matches/${id}`), enabled: Boolean(id) })
export const useScans = () => useQuery({
  queryKey: ['scans'],
  queryFn: async () => {
    const before = queryClient.getQueryData<Scan[]>(['scans'])
    const scans = await api<Scan[]>('/scans')
    // A scan just finished: its matches are new data everywhere else.
    // (Also when it started and finished between two polls.)
    if (before && scans.some((s) => s.status !== 'running' && before.find((b) => b.id === s.id)?.status !== s.status)) {
      for (const k of ['matches', 'assets', 'match']) void queryClient.invalidateQueries({ queryKey: [k] })
    }
    return scans
  },
  refetchInterval: (q) => (q.state.data?.some((s) => s.status === 'running') ? 2000 : false),
})
export const useCases = () => useQuery({ queryKey: ['cases'], queryFn: () => api<Case[]>('/cases') })
export const useCase = (id: string) => useQuery({ queryKey: ['case', id], queryFn: () => api<CaseDetail>(`/cases/${id}`) })
export const useAllowlist = () => useQuery({ queryKey: ['allowlist'], queryFn: () => api<Allow[]>('/allowlist') })

// ---- Mutations ----
export function useSetMatchStatus() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (v: { ids: string[]; status: 'new' | 'confirmed' | 'dismissed' }) => api<{ updated: number }>('/matches', { method: 'PATCH', json: v }),
    onSettled: () => { void qc.invalidateQueries({ queryKey: ['matches'] }); void qc.invalidateQueries({ queryKey: ['match'] }); void qc.invalidateQueries({ queryKey: ['assets'] }) },
  })
}

export function useStartScan() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (assetIds?: string[]) => api<{ id: string; assets: number }>('/scans', { method: 'POST', json: assetIds ? { asset_ids: assetIds } : {} }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['scans'] }),
  })
}

export function useUpdateMe() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (v: Partial<Pick<Me, 'workspace_mode' | 'experience' | 'scan_frequency' | 'lens_enabled' | 'llm_enabled' | 'density'>>) => api<Me>('/me', { method: 'PATCH', json: v }),
    onSuccess: (me) => qc.setQueryData(['me'], me),
  })
}

/** Upload one file: ask for a signed URL, PUT the bytes straight to storage (bucket or local route), then register the asset. */
export function uploadFile(file: File, meta: { title: string; collection_id?: string | null; position?: number | null }, onProgress: (p: number) => void) {
  return (async () => {
    const kind = file.type.startsWith('image/') ? 'image' : 'video'
    const up = await api<{ key: string; url: string; headers: Record<string, string> }>('/uploads', {
      method: 'POST', json: { filename: file.name, mime: file.type, size: file.size },
    })
    await new Promise<void>((resolve, reject) => {
      const xhr = new XMLHttpRequest()
      xhr.open('PUT', up.url)
      for (const [k, v] of Object.entries(up.headers)) xhr.setRequestHeader(k, v)
      xhr.upload.onprogress = (e) => e.lengthComputable && onProgress(e.loaded / e.total)
      xhr.onload = () => (xhr.status < 300 ? resolve() : reject(new ApiError(xhr.status, 'Upload failed. Try again.')))
      xhr.onerror = () => reject(new ApiError(0, 'Upload failed: network error'))
      xhr.send(file)
    })
    return api<{ id: string }>('/assets', {
      method: 'POST',
      json: { title: meta.title, kind, upload_key: up.key, ownership_attested: true, collection_id: meta.collection_id ?? null, position: meta.position ?? null },
    })
  })()
}
