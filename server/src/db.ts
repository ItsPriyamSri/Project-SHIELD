import postgres from 'postgres'
import { config } from './config.ts'

// Tagged-template queries: every ${value} is sent as a bind parameter, never spliced into SQL.
export const sql = postgres(config.DATABASE_URL, {
  max: 10,
  onnotice: () => {},
  transform: { undefined: null },
})
export type Sql = typeof sql

/** pgvector literal for a Float32Array. Passed as a bind parameter and cast with ::vector. */
export function vec(v: ArrayLike<number>): string {
  return '[' + Array.from(v, (x) => x.toFixed(6)).join(',') + ']'
}
