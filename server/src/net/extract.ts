import { Parser } from 'htmlparser2'

/**
 * Pull title/description text and media URLs out of untrusted HTML. Nothing is rendered or executed;
 * only attribute strings are read, resolved against the page URL and filtered to http(s).
 */
export type Extracted = { title: string; description: string; text: string; images: string[]; videos: string[] }

const VIDEO_EXT = /\.(mp4|webm|mkv|mov|m4v|m3u8)(\?|$)/i
const IMAGE_EXT = /\.(jpe?g|png|webp|avif|gif)(\?|$)/i

export function extractMedia(html: string, baseUrl: string, extraLinks: string[] = [], extraImages: string[] = []): Extracted {
  const images = new Set<string>(), videos = new Set<string>()
  let title = '', description = '', text = '', inTitle = false, skip = 0
  const add = (raw: string | undefined, kind: 'image' | 'video' | 'auto') => {
    if (!raw) return
    try {
      const u = new URL(raw.trim(), baseUrl)
      if (u.protocol !== 'http:' && u.protocol !== 'https:') return
      const s = u.toString()
      if (kind === 'video' || (kind === 'auto' && VIDEO_EXT.test(u.pathname))) videos.add(s)
      else if (kind === 'image' || (kind === 'auto' && IMAGE_EXT.test(u.pathname))) images.add(s)
    } catch { /* invalid URL in untrusted HTML: ignore that attribute */ }
  }
  const parser = new Parser({
    onopentag(name, a) {
      if (name === 'script' || name === 'style' || name === 'noscript') skip++
      if (name === 'title') inTitle = true
      if (name === 'meta') {
        const key = (a.property ?? a.name ?? '').toLowerCase()
        if (key === 'og:image' || key === 'twitter:image') add(a.content, 'image')
        if (key === 'og:video' || key === 'og:video:url' || key === 'og:video:secure_url') add(a.content, 'video')
        if ((key === 'og:title') && a.content) title = a.content
        if ((key === 'description' || key === 'og:description') && a.content) description = a.content
      }
      if (name === 'img') add(a.src ?? a['data-src'], 'image')
      if (name === 'video') { add(a.src, 'video'); add(a.poster, 'image') }
      if (name === 'source') add(a.src, a.type?.startsWith('image') ? 'image' : 'video')
      if (name === 'a') add(a.href, 'auto')
      // Telegram public previews put photos/video thumbs in background-image styles.
      const bg = /background-image:\s*url\(['"]?([^'")]+)/i.exec(a.style ?? '')
      if (bg) add(bg[1], 'image')
    },
    ontext(t) {
      if (inTitle && !title) title += t
      else if (!skip && text.length < 20_000) text += t.replace(/\s+/g, ' ')
    },
    onclosetag(name) {
      if (name === 'title') inTitle = false
      if (name === 'script' || name === 'style' || name === 'noscript') skip = Math.max(0, skip - 1)
    },
  }, { decodeEntities: true })
  parser.write(html)
  parser.end()
  for (const l of extraLinks) add(l, 'auto')
  for (const i of extraImages) add(i, 'image')
  return { title: title.trim().slice(0, 500), description: description.trim().slice(0, 1000), text: text.trim().slice(0, 20_000), images: [...images].slice(0, 20), videos: [...videos].slice(0, 3) }
}
