import { sql } from '../db.ts'
import { config } from '../config.ts'
import { align, type Pair } from '../media/align.ts'
import type { Evidence, Scores } from '@shield/shared'

type NN = { asset_id: string; apos: number; media_url: string; media_kind: string; cpos: number; tile: number; sim: number }

/**
 * Nearest neighbours between one candidate's frames and the given assets' frames.
 * ponytail: exact scan (the "+ 0" stops the planner from using HNSW with a post-filter that can miss rows);
 * fine while one owner's matched assets have tens of thousands of frames. Switch to hnsw.iterative_scan if that grows.
 */
export async function neighbours(candidateId: string, assetIds: string[], k = 3): Promise<NN[]> {
  return sql<NN[]>`
    SELECT nn.asset_id, nn.pos AS apos, cf.media_url, cf.media_kind, cf.pos AS cpos, cf.tile, nn.sim
    FROM candidate_frames cf
    CROSS JOIN LATERAL (
      SELECT af.asset_id, af.pos, 1 - (af.embedding <=> cf.embedding) AS sim
      FROM asset_frames af
      WHERE af.asset_id = ANY(${assetIds}::uuid[])
      ORDER BY (af.embedding <=> cf.embedding) + 0
      LIMIT ${k}
    ) nn
    WHERE cf.candidate_id = ${candidateId} AND nn.sim >= ${config.NEIGHBOUR_FLOOR}`
}

/** Title/alias/release-tag signal in candidate text, 0..1. */
export function intentScore(text: string, terms: string[], tags: readonly string[]): number {
  const t = text.toLowerCase()
  const hit = terms.some((term) => term.length >= 3 && t.includes(term.toLowerCase()))
  if (!hit) return 0
  return tags.some((tag) => t.includes(tag.toLowerCase())) ? 1 : 0.6
}

export type Verdict = { evidence: Evidence; scores: Scores } | null

/** Evidence ladder (PRD §9.4): L3 aligned run, L2 visual, L1 intent only. */
export function decide(nn: NN[], intent: number, assetKind: 'video' | 'image'): Verdict {
  const scores: Scores = { intent }
  if (nn.length > 0) {
    const best = nn.reduce((a, b) => (b.sim > a.sim ? b : a))
    scores.visual = Math.round(best.sim * 1000) / 1000
    if (best.media_kind === 'image') scores.tile = best.tile
    scores.bestPairs = [...nn].sort((a, b) => b.sim - a.sim).slice(0, 6)
      .map((p) => ({ assetPos: p.apos, candidatePos: p.cpos, mediaUrl: p.media_url, similarity: Math.round(p.sim * 1000) / 1000, tile: p.tile }))

    if (assetKind === 'video') {
      // Align each sampled video separately; keep the longest run.
      const byMedia = new Map<string, Pair[]>()
      for (const p of nn) {
        if (p.media_kind !== 'video') continue
        const list = byMedia.get(p.media_url) ?? []
        list.push({ assetPos: p.apos, candidatePos: p.cpos, similarity: p.sim })
        byMedia.set(p.media_url, list)
      }
      for (const [mediaUrl, pairs] of byMedia) {
        const a = align(pairs.filter((p) => p.similarity >= config.VISUAL_MIN))
        if (a && a.alignedSeconds > (scores.alignedSeconds ?? 0)) {
          scores.alignedSeconds = a.alignedSeconds
          scores.offsetMs = a.offsetMs
          scores.bestPairs = a.support.slice(0, 6).map((p) => ({ assetPos: p.assetPos, candidatePos: p.candidatePos, mediaUrl, similarity: Math.round(p.similarity * 1000) / 1000, tile: -1 }))
        }
      }
    }
    if ((scores.alignedSeconds ?? 0) >= config.ALIGN_MIN_SECONDS) return { evidence: 'L3', scores }
    if (scores.visual >= config.VISUAL_MIN) return { evidence: 'L2', scores }
  }
  return intent > 0 ? { evidence: 'L1', scores } : null
}
