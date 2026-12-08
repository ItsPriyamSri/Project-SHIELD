// JSON lines on stdout. Never pass secrets, tokens or notice identity fields.
type Level = 'debug' | 'info' | 'warn' | 'error'
function write(level: Level, msg: string, fields: Record<string, unknown> = {}) {
  const line = { level, msg, time: new Date().toISOString(), ...fields }
  ;(level === 'error' || level === 'warn' ? console.error : console.log)(JSON.stringify(line))
}
export const log = {
  debug: (m: string, f?: Record<string, unknown>) => process.env.LOG_DEBUG && write('debug', m, f),
  info: (m: string, f?: Record<string, unknown>) => write('info', m, f),
  warn: (m: string, f?: Record<string, unknown>) => write('warn', m, f),
  error: (m: string, f?: Record<string, unknown>) => write('error', m, f),
}
// Source errors can echo request URLs with keys in the query string.
export const redact = (s: string) => s.replace(/((?:api_?key|key|token|secret)=)[^&\s"']+/gi, '$1[redacted]')
export function errInfo(e: unknown) {
  return e instanceof Error ? { error: redact(e.message), stack: e.stack && redact(e.stack.split('\n').slice(0, 4).join(' | ')) } : { error: redact(String(e)) }
}
/** Log and exit on anything that escaped every handler; the platform restarts the process. */
export function exitOnCrash() {
  for (const ev of ['unhandledRejection', 'uncaughtException'] as const)
    process.on(ev, (e: unknown) => { write('error', ev, errInfo(e)); process.exit(1) })
}
