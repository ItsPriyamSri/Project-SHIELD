import { config } from './config.ts'
import { sql } from './db.ts'
import { log, exitOnCrash } from './log.ts'
import { createApp } from './http/app.ts'

export function startApi(port = config.PORT) {
  const server = createApp().listen(port, () => log.info('api listening', { port }))
  return server
}

if (import.meta.main) {
  exitOnCrash()
  const server = startApi()
  for (const sig of ['SIGTERM', 'SIGINT'] as const) {
    process.once(sig, () => {
      log.info('api stopping', { sig })
      server.close(async () => {
        await sql.end({ timeout: 5 })
        process.exit(0)
      })
      server.closeIdleConnections()
      setTimeout(() => process.exit(1), 10_000).unref()
    })
  }
}
