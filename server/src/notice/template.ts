import type { Scores } from '@shield/shared'

export type NoticeItem = { url: string; assetTitle: string; evidence: string; scores: Scores }

/**
 * DMCA §512(c)(3) notice. Identity fields stay as {{PLACEHOLDERS}}: the browser fills them from IndexedDB,
 * so the server never sees the owner's legal name, address or signature.
 */
export function dmcaNotice(items: NoticeItem[]): string {
  const works = [...new Set(items.map((i) => i.assetTitle))]
  const lines = items.map((i) => {
    const s = i.scores
    const proof = s.alignedSeconds ? `visual fingerprint match, ${Math.round(s.alignedSeconds)} s of matching footage in order`
      : s.visual ? `visual fingerprint match (similarity ${s.visual.toFixed(2)})` : 'title and description reference the work'
    return `- ${i.url}\n  Work: ${i.assetTitle}. Evidence: ${proof}.`
  })
  return `To whom it may concern,

I am the copyright owner, or authorised to act on behalf of the owner, of the following work${works.length > 1 ? 's' : ''}:
${works.map((w) => `- "${w}"`).join('\n')}

The following material infringes that copyright and I request that it be removed or access to it be disabled:
${lines.join('\n')}

Contact information:
{{NAME}}
{{ADDRESS}}
{{EMAIL}}
{{PHONE}}

I have a good faith belief that use of the material in the manner complained of is not authorised by the copyright owner, its agent, or the law.

The information in this notification is accurate, and under penalty of perjury, I am the owner, or an agent authorised to act on behalf of the owner, of an exclusive right that is allegedly infringed.

Signed: {{SIGNATURE}}
Date: {{DATE}}
`
}
