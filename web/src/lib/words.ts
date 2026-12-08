import type { Me } from '@shield/shared'

/** Vocabulary per workspace mode and experience (DESIGN §6.2). Guided never says candidate, L2, SSCD or allowlist. */
export function words(me: Pick<Me, 'workspace_mode' | 'experience'> | undefined) {
  const mode = me?.workspace_mode ?? 'creator'
  const pro = me?.experience === 'pro'
  return {
    mode,
    pro,
    asset: mode === 'course' ? 'lesson' : mode === 'catalog' ? 'title' : 'item',
    assets: mode === 'course' ? 'lessons' : mode === 'catalog' ? 'titles' : 'items',
    group: mode === 'course' ? 'course' : 'series',
    allow: pro ? 'Allowlist site' : 'Not mine — ignore this site',
    homeTitle: mode === 'course' ? 'Your courses' : mode === 'catalog' ? 'Work queue' : 'Where your work showed up',
  }
}

/** A verdict in plain words, before any numbers. */
export function verdict(m: { evidence: string; asset_kind: string; scores: { alignedSeconds?: number; visual?: number; tile?: number } }) {
  if (m.evidence === 'L3') {
    const s = Math.round(m.scores.alignedSeconds ?? 0)
    return `Same video: ${s >= 120 ? `${Math.round(s / 60)} min` : `${s} s`} matched in order`
  }
  if (m.evidence === 'L2') {
    if (m.asset_kind === 'image') return (m.scores.tile ?? -1) >= 0 ? 'Same photo, inside a larger picture' : 'Same photo'
    return 'Same frames found in the copy'
  }
  return 'Title points to your work; no picture proof yet'
}

export const EVIDENCE_LABEL = { L1: 'Intent', L2: 'Visual', L3: 'Fingerprint' } as const
