import { spawn } from 'node:child_process'
import { z } from 'zod'

/**
 * ffmpeg/ffprobe wrappers. Arguments are arrays (no shell), inputs are local file paths only and the
 * protocol whitelist forbids network protocols, so a crafted file (e.g. an HLS playlist) can't make
 * ffmpeg fetch URLs. Only net/download.ts talks to the network.
 */
const SAFE_INPUT = ['-protocol_whitelist', 'file,pipe']

export function assertLocalPath(path: string) {
  if (/^[a-z][a-z0-9+.-]*:/i.test(path)) throw new Error('ffmpeg input must be a local path')
}

export function run(cmd: 'ffmpeg' | 'ffprobe', args: string[], opts: { timeoutMs?: number; onStdout?: (b: Buffer) => void } = {}) {
  return new Promise<{ stdout: string; stderr: string }>((resolve, reject) => {
    const p = spawn(cmd, args, { stdio: ['ignore', 'pipe', 'pipe'] })
    let stdout = '', stderr = ''
    const timer = setTimeout(() => p.kill('SIGKILL'), opts.timeoutMs ?? 10 * 60_000)
    p.stdout.on('data', (b: Buffer) => (opts.onStdout ? opts.onStdout(b) : (stdout += b)))
    p.stderr.on('data', (b: Buffer) => {
      stderr += b
      if (stderr.length > 2_000_000) stderr = stderr.slice(-1_000_000)
    })
    p.on('error', (e) => { clearTimeout(timer); reject(e) })
    p.on('close', (code, signal) => {
      clearTimeout(timer)
      if (code === 0) resolve({ stdout, stderr })
      else reject(new Error(`${cmd} failed (${signal ?? code}): ${stderr.trim().split('\n').slice(-2).join(' ')}`))
    })
  })
}

const Probe = z.object({
  streams: z.array(z.object({
    codec_type: z.string(),
    codec_name: z.string().optional(),
    width: z.number().optional(),
    height: z.number().optional(),
    nb_frames: z.string().optional(),
  })).default([]),
  format: z.object({ format_name: z.string(), duration: z.string().optional(), size: z.string().optional() }),
})

export type ProbeResult = { kind: 'video' | 'image'; durationS: number; width: number; height: number; hasAudio: boolean }

const IMAGE_FORMATS = /(^|,)(image2|png_pipe|jpeg_pipe|webp_pipe|bmp_pipe|gif|avif|heif|tiff_pipe)(,|$)/

export async function probe(path: string): Promise<ProbeResult> {
  assertLocalPath(path)
  const { stdout } = await run('ffprobe', [...SAFE_INPUT, '-v', 'error', '-print_format', 'json', '-show_format', '-show_streams', path], { timeoutMs: 30_000 })
  const p = Probe.parse(JSON.parse(stdout))
  const v = p.streams.find((s) => s.codec_type === 'video')
  if (!v || !v.width || !v.height) throw new Error('No picture found in this file')
  const durationS = Number(p.format.duration ?? 0) || 0
  const isImage = IMAGE_FORMATS.test(p.format.format_name) || (durationS < 0.1 && (v.nb_frames ?? '1') === '1')
  return { kind: isImage ? 'image' : 'video', durationS, width: v.width, height: v.height, hasAudio: p.streams.some((s) => s.codec_type === 'audio') }
}

export const SIDE = 320 // SSCD "skew_320": resize to 320x320
const FRAME_BYTES = SIDE * SIDE * 3

export type RawFrame = { posMs: number; rgb: Buffer; jpegIndex: number }

/**
 * Sample a video segment: one frame per second plus scene changes, in one decode pass.
 * Emits raw 320x320 RGB frames (for the descriptor) and writes a small JPEG per frame into jpegDir (for the UI).
 */
export async function sampleVideo(path: string, opts: { startS: number; durationS: number; jpegDir: string; maxFrames?: number }, onFrame: (f: RawFrame) => Promise<void> | void) {
  assertLocalPath(path)
  const select = `select='isnan(prev_selected_t)+gte(t-prev_selected_t\\,1)+gt(scene\\,0.3)'`
  const filter = `[0:v]${select},showinfo,split=2[a][b];[a]scale=${SIDE}:${SIDE}:flags=area,format=rgb24[raw];[b]scale=-2:240[thumb]`
  const args = [
    ...SAFE_INPUT, '-v', 'info', '-nostdin',
    '-ss', String(opts.startS), '-t', String(opts.durationS), '-i', path,
    '-filter_complex', filter,
    '-map', '[raw]', '-fps_mode', 'vfr', '-f', 'rawvideo', 'pipe:1',
    '-map', '[thumb]', '-fps_mode', 'vfr', '-q:v', '5', `${opts.jpegDir}/%06d.jpg`,
  ]
  return decodeFrames(args, opts.startS, opts.maxFrames ?? 100_000, onFrame)
}

/** Decode a single image (or the first frame) to one raw 320x320 RGB frame, optionally mirrored or cropped. */
export async function imageFrame(path: string, vf = ''): Promise<Buffer> {
  assertLocalPath(path)
  const chunks: Buffer[] = []
  await run('ffmpeg', [...SAFE_INPUT, '-v', 'error', '-nostdin', '-i', path, '-frames:v', '1',
    '-vf', `${vf ? vf + ',' : ''}scale=${SIDE}:${SIDE}:flags=area,format=rgb24`, '-f', 'rawvideo', 'pipe:1'],
  { timeoutMs: 60_000, onStdout: (b) => chunks.push(b) })
  const buf = Buffer.concat(chunks)
  if (buf.length !== FRAME_BYTES) throw new Error('Could not decode image')
  return buf
}

/** Small JPEG thumbnail of an image for the compare view. */
export async function imageThumb(path: string, out: string) {
  assertLocalPath(path)
  await run('ffmpeg', [...SAFE_INPUT, '-v', 'error', '-nostdin', '-y', '-i', path, '-frames:v', '1', '-vf', 'scale=-2:480', '-q:v', '4', out], { timeoutMs: 60_000 })
}

async function decodeFrames(args: string[], startS: number, maxFrames: number, onFrame: (f: RawFrame) => Promise<void> | void) {
  let pending = Buffer.alloc(0)
  const frames: Buffer[] = []
  const { stderr } = await run('ffmpeg', args, {
    timeoutMs: 30 * 60_000,
    onStdout: (b) => {
      pending = Buffer.concat([pending, b])
      while (pending.length >= FRAME_BYTES) {
        if (frames.length < maxFrames) frames.push(pending.subarray(0, FRAME_BYTES))
        pending = pending.subarray(FRAME_BYTES)
      }
    },
  })
  // showinfo prints one line per selected frame, in output order: "... pts_time:12.345 ..."
  const times = [...stderr.matchAll(/showinfo.*?pts_time:\s*([\d.]+)/g)].map((m) => Number(m[1]))
  for (let i = 0; i < frames.length; i++) {
    await onFrame({ posMs: Math.round(((times[i] ?? i) + startS) * 1000), rgb: frames[i]!, jpegIndex: i + 1 })
  }
  return frames.length
}
