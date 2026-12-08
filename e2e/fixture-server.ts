/**
 * Fixture "internet" for local demos and the Playwright happy path. Never used in production
 * (FIXTURE_SOURCES is refused when NODE_ENV=production).
 *
 * Generates a synthetic original clip plus two pirate edits, then serves:
 *   GET /search            fixture search hits (the `fixture` source adapter reads this)
 *   GET /watch.html etc.   pirate pages linking the edited clips
 *   GET /original.mp4      the original, for the test to upload
 *
 * FIXTURE_VIDEO=/path/film.mp4 FIXTURE_TITLE="Film" builds the pirate edits from a real film instead
 * (used to record the static demo; see e2e/capture-demo.ts).
 */
import { execFileSync } from 'node:child_process'
import { createServer } from 'node:http'
import { existsSync, mkdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

const PORT = Number(process.env.FIXTURE_PORT ?? 4599)
const SOURCE = process.env.FIXTURE_VIDEO
const TITLE = process.env.FIXTURE_TITLE ?? 'Night Orbit'
const dir = join(import.meta.dirname, SOURCE ? '.fixtures-film' : '.fixtures')
mkdirSync(dir, { recursive: true })
const ff = (...args: string[]) => execFileSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', ...args])
const file = (n: string) => join(dir, n)

if (SOURCE && !existsSync(file('original.mp4'))) {
  // Pirate edits of a real film: a cropped, re-encoded 4-minute excerpt with a 10 s intro, and a mirrored, colour-shifted excerpt.
  ff('-i', SOURCE, '-c', 'copy', file('original.mp4'))
  ff('-f', 'lavfi', '-i', 'color=c=black:s=640x360:r=24:d=10', '-ss', '60', '-t', '240', '-i', SOURCE, '-filter_complex',
    '[1:v]crop=iw*0.8:ih*0.8,scale=640:360,setsar=1[v];[0:v][v]concat=n=2:v=1[out]', '-map', '[out]', '-b:v', '350k', '-pix_fmt', 'yuv420p', file('crop.mp4'))
  ff('-ss', '300', '-t', '150', '-i', SOURCE, '-vf', 'hflip,eq=saturation=1.4,scale=640:-2', '-b:v', '450k', '-an', '-pix_fmt', 'yuv420p', file('mirror.mp4'))
  ff('-f', 'lavfi', '-i', 'life=s=480x270:r=25', '-t', '20', '-pix_fmt', 'yuv420p', file('unrelated.mp4'))
}
if (!existsSync(file('original.mp4'))) {
  ff('-f', 'lavfi', '-i', 'mandelbrot=s=480x270:r=25', '-f', 'lavfi', '-i', 'testsrc2=s=480x270:r=25', '-filter_complex', '[0][1]blend=all_mode=addition,hue=H=t/4', '-t', '40', '-pix_fmt', 'yuv420p', file('original.mp4'))
  ff('-i', file('original.mp4'), '-vf', 'crop=iw*0.85:ih*0.85,scale=640:-2', '-b:v', '400k', '-pix_fmt', 'yuv420p', file('crop.mp4'))
  ff('-i', file('original.mp4'), '-vf', 'hflip,eq=saturation=1.4', '-b:v', '500k', '-pix_fmt', 'yuv420p', file('mirror.mp4'))
  ff('-f', 'lavfi', '-i', 'life=s=480x270:r=25', '-t', '20', '-pix_fmt', 'yuv420p', file('unrelated.mp4'))
}

const page = (title: string, clip: string) => `<html><head><title>${title}</title></head><body><h1>${title}</h1><video src="/${clip}"></video></body></html>`

const server = createServer((req, res) => {
  const u = new URL(req.url ?? '/', `http://127.0.0.1:${PORT}`)
  if (u.pathname === '/search') {
    res.setHeader('content-type', 'application/json')
    return res.end(JSON.stringify({ hits: [
      { url: `http://hdmoviezone.localhost:${PORT}/watch.html`, title: `${TITLE} HDRip free download`, snippet: 'full movie 720p' },
      { url: `http://filmymirror.localhost:${PORT}/mirror.html`, title: `${TITLE} full movie WEBRip`, snippet: 'watch online' },
      { url: `http://reactiontube.localhost:${PORT}/other.html`, title: `${TITLE} trailer reaction`, snippet: 'my thoughts' },
    ] }))
  }
  const pages: Record<string, string> = {
    '/watch.html': page(`${TITLE} HDRip`, 'crop.mp4'),
    '/mirror.html': page(`${TITLE} WEBRip`, 'mirror.mp4'),
    '/other.html': page(`${TITLE} trailer reaction`, 'unrelated.mp4'),
  }
  if (pages[u.pathname]) { res.setHeader('content-type', 'text/html'); return res.end(pages[u.pathname]) }
  const clip = u.pathname.slice(1)
  if (/^(original|crop|mirror|unrelated)\.mp4$/.test(clip)) { res.setHeader('content-type', 'video/mp4'); return res.end(readFileSync(file(clip))) }
  res.statusCode = 404
  res.end()
})
// Loopback only, on both stacks: `*.localhost` may resolve to ::1. Distinct *.localhost names give separate "sites" for grouping.
server.listen(PORT, '127.0.0.1')
createServer((req, res) => server.emit('request', req, res)).listen(PORT, '::1', () => console.log(JSON.stringify({ msg: 'fixture server', url: `http://127.0.0.1:${PORT}` })))
