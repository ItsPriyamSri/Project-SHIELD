import { access } from 'node:fs/promises'
import { config, isProd } from '../config.ts'
import { log } from '../log.ts'
import { SIDE } from './ffmpeg.ts'

/** 512-d L2-normalised descriptor for a batch of raw 320x320 RGB frames. */
export type Describe = (frames: Buffer[]) => Promise<Float32Array[]>
export const DIM = 512

const MEAN = [0.485, 0.456, 0.406]
const STD = [0.229, 0.224, 0.225]

function l2(v: Float32Array) {
  let s = 0
  for (const x of v) s += x * x
  const n = Math.sqrt(s) || 1
  for (let i = 0; i < v.length; i++) v[i]! /= n
  return v
}

/** SSCD via onnxruntime-node. run() executes on onnxruntime's own thread pool, so the event loop stays free. */
async function sscd(): Promise<Describe> {
  const ort = await import('onnxruntime-node')
  const session = await ort.InferenceSession.create(config.MODEL_PATH, { graphOptimizationLevel: 'all' })
  const input = session.inputNames[0]!, output = session.outputNames[0]!
  const px = SIDE * SIDE
  return async (frames) => {
    const out: Float32Array[] = []
    for (let b = 0; b < frames.length; b += 8) {
      const batch = frames.slice(b, b + 8)
      const data = new Float32Array(batch.length * 3 * px)
      batch.forEach((rgb, n) => {
        const base = n * 3 * px
        for (let i = 0; i < px; i++) {
          for (let c = 0; c < 3; c++) data[base + c * px + i] = (rgb[i * 3 + c]! / 255 - MEAN[c]!) / STD[c]!
        }
      })
      const res = await session.run({ [input]: new ort.Tensor('float32', data, [batch.length, 3, SIDE, SIDE]) })
      const emb = res[output]!.data as Float32Array
      for (let n = 0; n < batch.length; n++) out.push(l2(emb.slice(n * DIM, (n + 1) * DIM)))
    }
    return out
  }
}

/**
 * Dev/test fallback when the model file is absent: mean-centred 13x13 colour grid (507 dims, padded to 512).
 * Matches near-identical copies only. ponytail: deliberately crude; never used in production.
 */
export const tinyDescribe: Describe = async (frames) => frames.map((rgb) => {
  const g = 13, cell = SIDE / g, v = new Float32Array(DIM)
  for (let gy = 0; gy < g; gy++) for (let gx = 0; gx < g; gx++) {
    const sums = [0, 0, 0]
    let n = 0
    for (let y = Math.floor(gy * cell); y < Math.floor((gy + 1) * cell); y += 2) for (let x = Math.floor(gx * cell); x < Math.floor((gx + 1) * cell); x += 2) {
      const i = (y * SIDE + x) * 3
      sums[0]! += rgb[i]!; sums[1]! += rgb[i + 1]!; sums[2]! += rgb[i + 2]!; n++
    }
    for (let c = 0; c < 3; c++) v[(gy * g + gx) * 3 + c] = sums[c]! / n / 255
  }
  let mean = 0
  for (let i = 0; i < g * g * 3; i++) mean += v[i]!
  mean /= g * g * 3
  for (let i = 0; i < g * g * 3; i++) v[i]! -= mean
  return l2(v)
})

let cached: Promise<{ describe: Describe; name: string }> | null = null

export function descriptor() {
  cached ??= (async () => {
    try {
      await access(config.MODEL_PATH)
      return { describe: await sscd(), name: 'sscd' }
    } catch (e) {
      if (isProd) throw new Error(`SSCD model missing at ${config.MODEL_PATH}; see models/README.md`)
      log.warn('SSCD model not found; using tiny dev descriptor (near-identical copies only)', { path: config.MODEL_PATH, cause: String(e) })
      return { describe: tinyDescribe, name: 'tiny' }
    }
  })()
  return cached
}
