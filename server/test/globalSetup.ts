import postgres from 'postgres'

// Fresh test database per run, migrated from db/migrations.
export default async function setup() {
  const url = new URL(process.env.TEST_DATABASE_URL ?? 'postgres://shield:shield@127.0.0.1:5432/shield_test')
  const name = url.pathname.slice(1)
  const admin = postgres({ host: url.hostname, port: Number(url.port), user: url.username, password: url.password, database: 'postgres', onnotice: () => {} })
  await admin.unsafe(`DROP DATABASE IF EXISTS "${name}" WITH (FORCE)`)
  await admin.unsafe(`CREATE DATABASE "${name}"`)
  await admin.end()
  process.env.DATABASE_URL = url.toString()
  const { migrate } = await import('../src/migrate.ts')
  const { sql } = await import('../src/db.ts')
  await migrate()
  await sql.end()
}
