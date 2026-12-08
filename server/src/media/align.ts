/**
 * Temporal alignment: does a run of candidate frames match the original at one consistent time offset?
 * Each neighbour pair votes for offset = assetPos - candidatePos (1 s buckets, ±1 bucket tolerance).
 * The best offset's supporting candidate frames form runs; gaps up to maxGapMs are allowed (cuts, ads).
 */
export type Pair = { assetPos: number; candidatePos: number; similarity: number }

export type Alignment = { offsetMs: number; alignedSeconds: number; support: Pair[] }

export function align(pairs: Pair[], opts: { bucketMs?: number; maxGapMs?: number } = {}): Alignment | null {
  const bucketMs = opts.bucketMs ?? 1000
  const maxGapMs = opts.maxGapMs ?? 5000
  if (pairs.length === 0) return null

  const votes = new Map<number, number>()
  for (const p of pairs) {
    const b = Math.round((p.assetPos - p.candidatePos) / bucketMs)
    votes.set(b, (votes.get(b) ?? 0) + p.similarity)
  }
  // Score each bucket with its neighbours (±1) to tolerate frame-timing jitter.
  let bestBucket = 0, bestScore = -1
  for (const b of votes.keys()) {
    const s = (votes.get(b - 1) ?? 0) + (votes.get(b) ?? 0) + (votes.get(b + 1) ?? 0)
    if (s > bestScore) { bestScore = s; bestBucket = b }
  }

  // Best pair per candidate position that agrees with the offset.
  const byCand = new Map<number, Pair>()
  for (const p of pairs) {
    if (Math.abs(Math.round((p.assetPos - p.candidatePos) / bucketMs) - bestBucket) > 1) continue
    const cur = byCand.get(p.candidatePos)
    if (!cur || p.similarity > cur.similarity) byCand.set(p.candidatePos, p)
  }
  const support = [...byCand.values()].sort((a, b) => a.candidatePos - b.candidatePos)
  if (support.length === 0) return null

  // Longest run with gaps <= maxGapMs, measured in candidate time.
  let bestStart = 0, bestEnd = 0, runStart = 0
  for (let i = 1; i <= support.length; i++) {
    if (i === support.length || support[i]!.candidatePos - support[i - 1]!.candidatePos > maxGapMs) {
      if (support[i - 1]!.candidatePos - support[runStart]!.candidatePos > support[bestEnd]!.candidatePos - support[bestStart]!.candidatePos) {
        bestStart = runStart; bestEnd = i - 1
      }
      runStart = i
    }
  }
  const run = support.slice(bestStart, bestEnd + 1)
  // A single frame counts as ~1 s of footage.
  const alignedSeconds = Math.round((run.at(-1)!.candidatePos - run[0]!.candidatePos) / 100) / 10 + (run.length > 0 ? 1 : 0)
  const offsetMs = Math.round(run.reduce((s, p) => s + (p.assetPos - p.candidatePos), 0) / run.length)
  return { offsetMs, alignedSeconds, support: run }
}
