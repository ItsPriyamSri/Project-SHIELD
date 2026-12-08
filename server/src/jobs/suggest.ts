import { sql } from '../db.ts'
import { expandQuery, llmConfigured } from '../llm.ts'

type Target = { title: string; year: number | null; language: string | null; kind: string }

/** LLM-1: store suggested terms unapproved (shown with the "Suggested" tag until the owner approves). */
export async function suggestTerms(p: { owner_id: string; asset_id?: string; collection_id?: string }) {
  const [user] = await sql<{ llm_enabled: boolean }[]>`SELECT llm_enabled FROM users WHERE id = ${p.owner_id}`
  if (!user?.llm_enabled || !llmConfigured()) return
  const [target] = p.asset_id
    ? await sql<Target[]>`SELECT title, year, language, kind FROM assets WHERE id = ${p.asset_id} AND owner_id = ${p.owner_id}`
    : await sql<Target[]>`SELECT title, year, language, kind FROM collections WHERE id = ${p.collection_id ?? null} AND owner_id = ${p.owner_id}`
  if (!target) return
  for (const term of await expandQuery(target.title, target)) {
    await sql`
      INSERT INTO search_terms (owner_id, asset_id, collection_id, term, source, approved)
      SELECT ${p.owner_id}, ${p.asset_id ?? null}, ${p.collection_id ?? null}, ${term}, 'llm', false
      WHERE NOT EXISTS (SELECT 1 FROM search_terms WHERE owner_id = ${p.owner_id}
        AND asset_id IS NOT DISTINCT FROM ${p.asset_id ?? null}::uuid AND collection_id IS NOT DISTINCT FROM ${p.collection_id ?? null}::uuid
        AND lower(term) = lower(${term}))`
  }
}
