import { z } from 'zod'

// The web CSP has no 'unsafe-eval': skip zod's Function() probe in browsers (it logs a CSP violation). Server keeps the JIT.
if (typeof window !== 'undefined') z.config({ jitless: true })

// ---- Enums (mirror CHECK constraints in db/migrations/001_init.sql) ----
export const WorkspaceMode = z.enum(['creator', 'course', 'catalog'])
export const Experience = z.enum(['guided', 'pro'])
export const ScanFrequency = z.enum(['off', 'daily', 'weekly'])
export const Density = z.enum(['comfortable', 'compact'])
export const AssetKind = z.enum(['video', 'image'])
export const CollectionKind = z.enum(['course', 'series'])
export const FpStatus = z.enum(['pending', 'processing', 'ready', 'failed'])
export const Evidence = z.enum(['L1', 'L2', 'L3'])
export const MatchStatus = z.enum(['new', 'confirmed', 'dismissed', 'actioned', 'removed'])
export const CaseStatus = z.enum(['sent', 'removed', 'still_live', 'reappeared'])
export const AllowKind = z.enum(['domain', 'channel', 'url'])
export const SourceId = z.enum(['web', 'telegram', 'youtube', 'lens', 'known_sites', 'fixture'])

export type WorkspaceMode = z.infer<typeof WorkspaceMode>
export type Experience = z.infer<typeof Experience>
export type Evidence = z.infer<typeof Evidence>
export type MatchStatus = z.infer<typeof MatchStatus>
export type CaseStatus = z.infer<typeof CaseStatus>
export type AssetKind = z.infer<typeof AssetKind>
export type SourceId = z.infer<typeof SourceId>

const id = z.string().uuid()
const title = z.string().trim().min(1).max(300)
const aliases = z.array(z.string().trim().min(1).max(200)).max(50).default([])

// ---- Request bodies ----
export const UpdateMe = z.object({
  workspace_mode: WorkspaceMode.optional(),
  experience: Experience.optional(),
  scan_frequency: ScanFrequency.optional(),
  lens_enabled: z.boolean().optional(),
  llm_enabled: z.boolean().optional(),
  density: Density.optional(),
}).strict()

export const CreateCollection = z.object({
  kind: CollectionKind,
  title,
  aliases,
  year: z.number().int().min(1900).max(2100).nullish(),
  language: z.string().max(40).nullish(),
}).strict()

export const UploadRequest = z.object({
  filename: z.string().min(1).max(300),
  mime: z.string().regex(/^(video|image)\/[a-z0-9.+-]+$/i),
  size: z.number().int().positive(),
}).strict()

export const CreateAsset = z.object({
  title,
  aliases,
  year: z.number().int().min(1900).max(2100).nullish(),
  language: z.string().max(40).nullish(),
  collection_id: id.nullish(),
  position: z.number().int().min(0).nullish(),
  kind: AssetKind,
  upload_key: z.string().regex(/^u\/[0-9a-f-]{36}\/[0-9a-f-]{36}$/),
  ownership_attested: z.literal(true),
}).strict()

export const UpdateAsset = z.object({
  title: title.optional(),
  aliases: aliases.optional(),
  collection_id: id.nullish(),
  position: z.number().int().min(0).nullish(),
}).strict()

export const ImportFolder = z.object({
  path: z.string().min(1).max(500),
  collection_id: id.nullish(),
  ownership_attested: z.literal(true),
}).strict()

export const AddTerm = z.object({
  asset_id: id.optional(),
  collection_id: id.optional(),
  term: z.string().trim().min(2).max(200),
}).strict().refine((v) => Boolean(v.asset_id) !== Boolean(v.collection_id), 'exactly one of asset_id / collection_id')

export const UpdateTerm = z.object({ approved: z.boolean() }).strict()

export const StartScan = z.object({
  asset_ids: z.array(id).max(500).optional(), // omitted = all ready assets of the owner
}).strict()

export const MatchFilter = z.object({
  status: MatchStatus.optional(),
  evidence: Evidence.optional(),
  min_evidence: Evidence.optional(),
  asset_id: id.optional(),
  collection_id: id.optional(),
  platform: z.string().max(40).optional(),
  limit: z.coerce.number().int().min(1).max(500).default(200),
})

export const UpdateMatches = z.object({
  ids: z.array(id).min(1).max(500),
  status: z.enum(['new', 'confirmed', 'dismissed']),
}).strict()

export const AddAllow = z.object({
  kind: AllowKind,
  value: z.string().trim().min(1).max(500),
  reason: z.string().max(300).optional(),
}).strict()

export const DraftNotice = z.object({ match_ids: z.array(id).min(1).max(200) }).strict()

export const MarkSent = z.object({
  match_ids: z.array(id).min(1).max(200),
  route_id: z.string().max(60),
  notice_text: z.string().min(50).max(20000),
  attest_good_faith: z.literal(true),
  attest_perjury: z.literal(true),
}).strict()

// ---- Shared response shapes (subset used by the web app) ----
export type Me = {
  id: string; email: string; name: string
  workspace_mode: WorkspaceMode | null; experience: Experience
  scan_frequency: z.infer<typeof ScanFrequency>; lens_enabled: boolean; llm_enabled: boolean
  density: z.infer<typeof Density>; youtube_channel: { id: string; title: string } | null
  instance: { selfHosted: boolean; llmConfigured: boolean; sources: Record<string, boolean> }
}

export type Scores = {
  visual?: number
  alignedSeconds?: number
  offsetMs?: number
  intent?: number
  tile?: number
  bestPairs?: { assetPos: number; candidatePos: number; mediaUrl: string; similarity: number; tile: number }[]
}

export const RELEASE_TAGS = ['HDRip', 'WEB-DL', 'WEBRip', 'CAMRip', 'HDCAM', 'BluRay', '1080p', '720p', '480p', 'telegram', 'download', 'free'] as const

// Notice template: used by the server, and by the static demo build (ADR-0008).
export { dmcaNotice, type NoticeItem } from './notice.ts'
