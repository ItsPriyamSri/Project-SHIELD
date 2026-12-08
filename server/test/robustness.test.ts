import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { run, sampleVideo, imageFrame } from '../src/media/ffmpeg.ts'
import { descriptor } from '../src/media/descriptor.ts'
import { align, type Pair } from '../src/media/align.ts'

/**
 * Robustness suite (PRD §12): edited copies of a synthetic "film" must align (L3); unrelated footage must not.
 * Prints per-edit similarity / aligned seconds so thresholds in config.ts can be tuned.
 * Set ROBUSTNESS_SOURCE=/path/to/clip.mp4 to run on real footage instead of the synthetic clip.
 */
let dir = ''
let original = ''
const DURATION = 60

async function make(out: string, args: string[]) {
  await run('ffmpeg', ['-v', 'error', '-y', ...args, out], { timeoutMs: 120_000 })
  return out
}

async function frames(path: string) {
  const { describe } = await descriptor()
  const f: { pos: number; rgb: Buffer }[] = []
  const tmp = await mkdtemp(join(dir, 'j'))
  await sampleVideo(path, { startS: 0, durationS: 3600, jpegDir: tmp }, (x) => { f.push({ pos: x.posMs, rgb: x.rgb }) })
  const v = await describe(f.map((x) => x.rgb))
  return f.map((x, i) => ({ pos: x.pos, v: v[i]! }))
}

const dot = (a: Float32Array, b: Float32Array) => { let s = 0; for (let i = 0; i < a.length; i++) s += a[i]! * b[i]!; return s }

function compare(orig: { pos: number; v: Float32Array }[], cand: { pos: number; v: Float32Array }[], floor: number) {
  const pairs: Pair[] = []
  let best = 0
  for (const c of cand) {
    const nn = orig.map((o) => ({ o, s: dot(o.v, c.v) })).sort((a, b) => b.s - a.s).slice(0, 3)
    best = Math.max(best, nn[0]?.s ?? 0)
    for (const { o, s } of nn) if (s >= floor) pairs.push({ assetPos: o.pos, candidatePos: c.pos, similarity: s })
  }
  return { best, aligned: align(pairs)?.alignedSeconds ?? 0 }
}

describe('fingerprint robustness', () => {
  let orig: { pos: number; v: Float32Array }[] = []
  let name = ''
  const results: Record<string, { best: number; aligned: number }> = {}

  beforeAll(async () => {
    dir = await mkdtemp(join(tmpdir(), 'shield-robust-'))
    name = (await descriptor()).name
    original = process.env.ROBUSTNESS_SOURCE ?? await make(join(dir, 'orig.mp4'), [
      '-f', 'lavfi', '-i', `mandelbrot=s=640x360:rate=25:end_scale=0.0005,format=yuv420p,trim=duration=${DURATION / 2}`,
      '-f', 'lavfi', '-i', `testsrc2=s=640x360:rate=25:d=${DURATION / 2},hue=h=t*20`,
      '-filter_complex', '[0:v][1:v]concat=n=2:v=1[v]', '-map', '[v]', '-c:v', 'libx264', '-crf', '20',
    ])
    orig = await frames(original)
  })
  afterAll(async () => {
    await mkdir('../test-results', { recursive: true })
    await writeFile('../test-results/robustness.json', JSON.stringify({ descriptor: name, results }, null, 1))
    await rm(dir, { recursive: true, force: true })
  })

  const edits: [string, string[]][] = [
    ['reencode_lowbitrate', ['-c:v', 'libx264', '-b:v', '150k']],
    ['crop_80', ['-vf', 'crop=iw*0.8:ih*0.8']],
    ['reframe_9x16', ['-vf', 'crop=ih*9/16:ih,scale=360:640']],
    ['letterbox', ['-vf', 'scale=640:270,pad=640:360:0:45']],
    ['caption_bar', ['-vf', 'drawbox=y=ih*0.8:w=iw:h=ih*0.2:color=black@0.9:t=fill']],
    ['logo_overlay', ['-vf', 'drawbox=x=iw*0.75:y=20:w=120:h=60:color=white@0.8:t=fill']],
    ['colour_shift', ['-vf', 'eq=brightness=0.08:saturation=1.4:gamma=1.1']],
    ['mirror', ['-vf', 'hflip']],
    ['trim_middle', ['-ss', '12', '-t', '30']],
  ]

  for (const [edit, args] of edits) {
    it(`matches edited copy: ${edit}`, async () => {
      const copy = await make(join(dir, `${edit}.mp4`), ['-i', original, ...args, '-an'])
      const r = compare(orig, await frames(copy), 0.5)
      results[edit] = r
      if (name === 'sscd') expect(r.aligned, `${edit}: aligned seconds`).toBeGreaterThanOrEqual(15)
    })
  }

  it('matches with an inserted intro', async () => {
    const intro = await make(join(dir, 'intro.mp4'), ['-f', 'lavfi', '-i', 'color=c=navy:s=640x360:d=8:r=25', '-c:v', 'libx264'])
    const copy = await make(join(dir, 'with_intro.mp4'), ['-i', intro, '-i', original, '-filter_complex', '[0:v][1:v]concat=n=2:v=1[v]', '-map', '[v]'])
    const r = compare(orig, await frames(copy), 0.5)
    results.added_intro = r
    if (name === 'sscd') expect(r.aligned).toBeGreaterThanOrEqual(15)
  })

  it('does not align unrelated footage', async () => {
    const other = await make(join(dir, 'other.mp4'), ['-f', 'lavfi', '-i', 'cellauto=s=640x360:rate=25:rule=110,format=yuv420p', '-t', '40', '-c:v', 'libx264'])
    const r = compare(orig, await frames(other), 0.5)
    results.negative_unrelated = r
    expect(r.aligned).toBeLessThan(15)
  })

  it('image: matches a crop, a screenshot-style embed and a mirror', async () => {
    const img = await make(join(dir, 'still.png'), ['-ss', '5', '-i', original, '-frames:v', '1'])
    const { describe } = await descriptor()
    const [o, m] = await describe([await imageFrame(img), await imageFrame(img, 'hflip')])
    const embed = await make(join(dir, 'embed.png'), ['-i', img, '-vf', 'scale=iw/2:ih/2,pad=iw*2:ih*2:0:0:white'])
    const crops = ['', 'crop=iw/2:ih/2:0:0']
    const embedVecs = await describe(await Promise.all(crops.map((c) => imageFrame(embed, c))))
    const cropVec = (await describe([await imageFrame(img, 'crop=iw*0.75:ih*0.75')]))[0]!
    const best = (c: Float32Array) => Math.max(dot(o!, c), dot(m!, c))
    results.image_crop = { best: best(cropVec), aligned: 0 }
    results.image_embed_tile = { best: Math.max(...embedVecs.map(best)), aligned: 0 }
    if (name === 'sscd') {
      expect(best(cropVec)).toBeGreaterThan(0.6)
      expect(Math.max(...embedVecs.map(best))).toBeGreaterThan(0.6)
    }
  })
})
