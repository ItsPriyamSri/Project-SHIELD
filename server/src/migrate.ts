import { readdir, readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { sql } from './db.ts'
import { log } from './log.ts'

const dir = join(import.meta.dirname, '../../db/migrations')

export async function migrate() {
  await sql`CREATE TABLE IF NOT EXISTS schema_migrations (name text PRIMARY KEY, at timestamptz NOT NULL DEFAULT now())`
  const files = (await readdir(dir)).filter((f) => f.endsWith('.sql')).sort()
  // One transaction, one runner at a time (rolling deploys, scaled compose). Lock id is arbitrary but fixed.
  // Migrations must be additive and must not use CREATE INDEX CONCURRENTLY (can't run inside a transaction).
  await sql.begin(async (tx) => {
    await tx`SELECT pg_advisory_xact_lock(727274)`
    const done = new Set((await tx<{ name: string }[]>`SELECT name FROM schema_migrations`).map((r) => r.name))
    for (const file of files) {
      if (done.has(file)) continue
      await tx.unsafe(await readFile(join(dir, file), 'utf8')) // migration files are trusted repo content, not user input
      await tx`INSERT INTO schema_migrations (name) VALUES (${file})`
      log.info('migrated', { file })
    }
  })
}

if (import.meta.main) {
  await migrate()
  await sql.end()
}
