// Dev only: API and worker in one process (`pnpm dev`). Production runs them as two services.
// The .env is loaded here, not with --env-file, because node --watch crashes when that file is missing.
import { existsSync } from 'node:fs'

const env = new URL('../../.env', import.meta.url)
if (existsSync(env)) process.loadEnvFile(env)

const { migrate } = await import('./migrate.ts')
const { startApi } = await import('./api.ts')
const { startWorker } = await import('./worker.ts')
await migrate()
startApi()
startWorker(1)
