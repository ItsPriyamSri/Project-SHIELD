import { z } from 'zod'
import { log, errInfo } from '../log.ts'
import { platformOf } from '../sources/index.ts'

/** Where a notice for a URL goes (PRD FR-14). Shield never sends: the UI opens the form or a mailto for the human. */
export type Route = { id: string; label: string; kind: 'form' | 'email'; to: string | null; help: string }

const RdapEntity: z.ZodType<{ roles?: string[]; vcardArray?: unknown; entities?: unknown[] }> = z.lazy(() =>
  z.object({ roles: z.array(z.string()).optional(), vcardArray: z.unknown().optional(), entities: z.array(RdapEntity).optional() }).passthrough())
const Rdap = z.object({ entities: z.array(RdapEntity).default([]) }).passthrough()

function abuseEmail(entities: z.infer<typeof RdapEntity>[]): string | null {
  for (const e of entities) {
    if (e.roles?.includes('abuse')) {
      const card = Array.isArray(e.vcardArray) ? (e.vcardArray[1] as unknown[]) : []
      for (const f of card ?? []) if (Array.isArray(f) && f[0] === 'email' && typeof f[3] === 'string') return f[3]
    }
    const nested = abuseEmail((e.entities ?? []) as z.infer<typeof RdapEntity>[])
    if (nested) return nested
  }
  return null
}

/** Registrar/host abuse contact from RDAP (public, no key). Null when unknown. */
export async function rdapAbuse(host: string): Promise<string | null> {
  const domain = host.split('.').slice(-2).join('.')
  try {
    const r = await fetch(`https://rdap.org/domain/${encodeURIComponent(domain)}`, { signal: AbortSignal.timeout(10_000), redirect: 'follow' })
    if (!r.ok) return null
    const email = abuseEmail(Rdap.parse(await r.json()).entities)
    return email && z.string().email().safeParse(email).success ? email : null
  } catch (e) {
    log.info('rdap lookup failed', { domain, ...errInfo(e) })
    return null
  }
}

export async function routesFor(url: string): Promise<Route[]> {
  const platform = platformOf(url)
  if (platform === 'youtube') {
    return [{ id: 'youtube', label: 'YouTube copyright form', kind: 'form', to: 'https://www.youtube.com/copyright_complaint_form', help: 'Signed in as the rights owner, paste the notice details into the form.' }]
  }
  if (platform === 'telegram') {
    return [{ id: 'telegram', label: 'Telegram DMCA email', kind: 'email', to: 'dmca@telegram.org', help: 'Email the notice. Telegram acts on public channels only.' }]
  }
  const host = new URL(url).hostname
  return [
    { id: 'host', label: `Host / registrar abuse contact (${host})`, kind: 'email', to: await rdapAbuse(host),
      help: 'From the domain\'s public RDAP record. Also check the site\'s DMCA agent at dmca.copyright.gov.' },
    { id: 'google_search', label: 'Remove from Google Search', kind: 'form', to: 'https://reportcontent.google.com/forms/dmca_search', help: 'Delists the page from Google results even if the site ignores you.' },
  ]
}
