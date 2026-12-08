import { describe, expect, it } from 'vitest'
import { align, type Pair } from '../src/media/align.ts'

const pairs = (offsetMs: number, from: number, to: number, sim = 0.9): Pair[] =>
  Array.from({ length: to - from }, (_, i) => ({ assetPos: (from + i) * 1000 + offsetMs, candidatePos: (from + i) * 1000, similarity: sim }))

describe('align', () => {
  it('finds a constant offset run', () => {
    const a = align(pairs(300_000, 0, 60))!
    expect(a.offsetMs).toBe(300_000)
    expect(a.alignedSeconds).toBeGreaterThanOrEqual(59)
  })

  it('ignores decoys at other offsets', () => {
    const decoys = Array.from({ length: 20 }, (_, i) => ({ assetPos: i * 37_000, candidatePos: i * 1000, similarity: 0.95 }))
    const a = align([...pairs(42_000, 0, 40), ...decoys])!
    expect(a.offsetMs).toBe(42_000)
    expect(a.alignedSeconds).toBeGreaterThanOrEqual(39)
  })

  it('bridges short gaps but not long ones', () => {
    const a = align([...pairs(0, 0, 10), ...pairs(0, 13, 20), ...pairs(0, 60, 62)])!
    expect(a.alignedSeconds).toBeGreaterThanOrEqual(19)
    expect(a.alignedSeconds).toBeLessThan(30)
  })

  it('returns null for no pairs', () => {
    expect(align([])).toBeNull()
  })
})
