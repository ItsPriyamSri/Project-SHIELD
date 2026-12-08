import { z } from 'zod'
import { sql } from '../db.ts'
import { config } from '../config.ts'
import type { SourceId } from '@shield/shared'

/** One adapter interface for every discovery source (PRD §9.2). Responses are untrusted: zod-validated. */
export type Hit = {
  source: SourceId
  url: string
  title: string
  snippet: string
  /** Media already known from the source (YouTube thumbnails, Lens image), so no page fetch is needed. */
  media?: { url: string; kind: 'image' | 'video' }[]
}

export type SearchInput = { terms: string[]; queries: string[]; keyframeUrl?: string }

export interface Source {
  id: SourceId
  enabled(user: { lens_enabled: boolean }): boolean
  dailyBudget: number
  search(input: SearchInput): Promise<Hit[]>
}

export class SourceError extends Error {
  quota: boolean
  constructor(message: string, quota = false) { super(message); this.quota = quota }
}

async function getJson(url: string, init: RequestInit = {}) {
  const res = await fetch(url, { ...init, signal: AbortSignal.timeout(30_000) })
  if (res.status === 429 || res.status === 402) throw new SourceError(`rate limited (${res.status})`, true)
  if (!res.ok) throw new SourceError(`HTTP ${res.status}`)
  return res.json() as Promise<unknown>
}

// ---- TinyFish Search (web + Telegram + known piracy sites) ----
const TinySearch = z.object({
  results: z.array(z.object({ url: z.string().url(), title: z.string().default(''), snippet: z.string().default('') })).default([]),
})

async function tinySearch(query: string, extra: Record<string, string> = {}) {
  const u = new URL('https://api.search.tinyfish.ai')
  u.search = new URLSearchParams({ query, purpose: 'Find unauthorised copies of a creator\'s work to verify and report', ...extra }).toString()
  return TinySearch.parse(await getJson(u.toString(), { headers: { 'X-API-Key': config.TINYFISH_API_KEY ?? '' } })).results
}

const knownDomains = () => (process.env.KNOWN_PIRACY_DOMAINS ?? '').split(',').map((d) => d.trim()).filter(Boolean)

const web: Source = {
  id: 'web',
  dailyBudget: 200,
  enabled: () => Boolean(config.TINYFISH_API_KEY),
  async search({ queries }) {
    const hits: Hit[] = []
    for (const q of queries.slice(0, 6)) {
      for (const r of await tinySearch(q, { exclude_domains: 'youtube.com,t.me' })) hits.push({ source: 'web', ...r })
    }
    return hits
  },
}

const telegram: Source = {
  id: 'telegram',
  dailyBudget: 100,
  enabled: () => Boolean(config.TINYFISH_API_KEY),
  async search({ terms }) {
    const hits: Hit[] = []
    for (const t of terms.slice(0, 4)) {
      for (const r of await tinySearch(`"${t}"`, { include_domains: 't.me' })) hits.push({ source: 'telegram', ...r })
    }
    return hits
  },
}

const knownSites: Source = {
  id: 'known_sites',
  dailyBudget: 100,
  enabled: () => Boolean(config.TINYFISH_API_KEY) && knownDomains().length > 0,
  async search({ terms }) {
    const hits: Hit[] = []
    for (const t of terms.slice(0, 3)) {
      for (const r of await tinySearch(`"${t}"`, { include_domains: knownDomains().join(',') })) hits.push({ source: 'known_sites', ...r })
    }
    return hits
  },
}

// ---- YouTube Data API (search.list costs 100 units; thumbnails only, never the video) ----
const YtSearch = z.object({
  items: z.array(z.object({
    id: z.object({ videoId: z.string().regex(/^[\w-]{6,20}$/) }),
    snippet: z.object({ title: z.string(), description: z.string().default(''), channelTitle: z.string().default(''), channelId: z.string().default('') }),
  })).default([]),
})

const youtube: Source = {
  id: 'youtube',
  dailyBudget: 20,
  enabled: () => Boolean(config.YOUTUBE_API_KEY),
  async search({ terms }) {
    const hits: Hit[] = []
    for (const t of terms.slice(0, 2)) {
      const u = new URL('https://www.googleapis.com/youtube/v3/search')
      u.search = new URLSearchParams({ part: 'snippet', type: 'video', maxResults: '25', q: t, key: config.YOUTUBE_API_KEY ?? '' }).toString()
      for (const it of YtSearch.parse(await getJson(u.toString())).items) {
        const id = it.id.videoId
        hits.push({
          source: 'youtube',
          url: `https://www.youtube.com/watch?v=${id}`,
          title: it.snippet.title,
          snippet: `${it.snippet.channelTitle} · ${it.snippet.description}`,
          media: ['hqdefault', '1', '2', '3'].map((n) => ({ url: `https://i.ytimg.com/vi/${id}/${n}.jpg`, kind: 'image' as const })),
        })
      }
    }
    return hits
  },
}

// ---- SerpApi Google Lens (opt-in: sends one keyframe URL to Google) ----
const LensRes = z.object({
  exact_matches: z.array(z.object({ link: z.string().url(), title: z.string().default(''), source: z.string().default(''), thumbnail: z.string().url().optional() })).default([]),
  visual_matches: z.array(z.object({ link: z.string().url(), title: z.string().default(''), source: z.string().default(''), thumbnail: z.string().url().optional(), image: z.string().url().optional() })).default([]),
})

const lens: Source = {
  id: 'lens',
  dailyBudget: 8,
  enabled: (u) => u.lens_enabled && Boolean(config.SERPAPI_API_KEY),
  async search({ keyframeUrl }) {
    if (!keyframeUrl) return []
    const u = new URL('https://serpapi.com/search.json')
    u.search = new URLSearchParams({ engine: 'google_lens', url: keyframeUrl, api_key: config.SERPAPI_API_KEY ?? '' }).toString()
    const r = LensRes.parse(await getJson(u.toString()))
    return [...r.exact_matches, ...r.visual_matches.slice(0, 10)].map((m) => ({
      source: 'lens' as const,
      url: m.link,
      title: m.title,
      snippet: m.source,
      media: [('image' in m && m.image) || m.thumbnail].filter((x): x is string => Boolean(x)).map((url) => ({ url, kind: 'image' as const })),
    }))
  },
}

// ---- Fixture source (dev/e2e only; refused in production by config.ts) ----
const Fixture = z.object({ hits: z.array(z.object({ url: z.string().url(), title: z.string(), snippet: z.string().default('') })) })
const fixture: Source = {
  id: 'fixture',
  dailyBudget: 1000,
  enabled: () => config.FIXTURE_SOURCES && Boolean(process.env.FIXTURE_BASE_URL),
  async search({ terms }) {
    const u = new URL('/search', process.env.FIXTURE_BASE_URL)
    u.searchParams.set('q', terms.join(' | '))
    return Fixture.parse(await getJson(u.toString())).hits.map((h) => ({ source: 'fixture' as const, ...h }))
  },
}

export const sources: Source[] = [fixture, web, telegram, knownSites, youtube, lens]

export function sourceStatus() {
  return Object.fromEntries(sources.map((s) => [s.id, s.enabled({ lens_enabled: true })]))
}

/** Count one unit of a per-owner daily budget. Returns false (and counts nothing) when exhausted. */
export async function spend(ownerId: string, key: string, limit: number): Promise<boolean> {
  const [row] = await sql<{ count: number }[]>`
    INSERT INTO usage_counters (owner_id, key, day, count) VALUES (${ownerId}, ${key}, current_date, 1)
    ON CONFLICT (owner_id, key, day) DO UPDATE SET count = usage_counters.count + 1
    WHERE usage_counters.count < ${limit}
    RETURNING count`
  return Boolean(row)
}

/** Platform label from a URL (for routing and the UI). */
export function platformOf(url: string): string {
  const h = new URL(url).hostname.replace(/^www\./, '')
  if (h === 't.me' || h.endsWith('telegram.me')) return 'telegram'
  if (h.endsWith('youtube.com') || h === 'youtu.be') return 'youtube'
  if (h.endsWith('google.com')) return 'google'
  return 'web'
}

/** Normalise for dedupe: lowercase host, drop fragment, tracking params and trailing slash. */
export function normalizeUrl(raw: string): string {
  const u = new URL(raw)
  u.hash = ''
  u.hostname = u.hostname.toLowerCase().replace(/^www\./, '')
  for (const k of [...u.searchParams.keys()]) if (/^(utm_|fbclid|gclid|ref$|si$)/i.test(k)) u.searchParams.delete(k)
  u.searchParams.sort()
  let s = u.toString()
  if (s.endsWith('/') && u.pathname !== '/') s = s.slice(0, -1)
  return s
}

// ---- TinyFish Fetch (candidate pages) ----
const FetchRes = z.object({
  results: z.array(z.object({
    url: z.string(),
    final_url: z.string().optional(),
    title: z.string().nullable().optional(),
    description: z.string().nullable().optional(),
    text: z.string().nullable().optional(),
    links: z.array(z.string()).optional(),
    image_links: z.array(z.string()).optional(),
  })).default([]),
  errors: z.array(z.object({ url: z.string(), error: z.string(), status: z.number().optional() })).default([]),
})

export type FetchedPage = { title: string; description: string; html: string; links: string[]; images: string[] }

export async function tinyFetch(url: string): Promise<FetchedPage | { error: string; status?: number }> {
  const res = FetchRes.parse(await getJson('https://api.fetch.tinyfish.ai', {
    method: 'POST',
    headers: { 'X-API-Key': config.TINYFISH_API_KEY ?? '', 'content-type': 'application/json' },
    body: JSON.stringify({ urls: [url], format: 'html', links: true, image_links: true, ttl: 3600, per_url_timeout_ms: 45_000 }),
  }))
  const r = res.results[0]
  if (!r) {
    const e = res.errors[0]
    return { error: e?.error ?? 'unknown', status: e?.status }
  }
  return { title: r.title ?? '', description: r.description ?? '', html: r.text ?? '', links: r.links ?? [], images: r.image_links ?? [] }
}
