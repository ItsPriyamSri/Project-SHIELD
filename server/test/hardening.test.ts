import { afterAll, describe, expect, it } from 'vitest'
import { isPublicIp } from '../src/net/download.ts'
import { enqueue, resetStale } from '../src/jobs/queue.ts'
import { sql } from '../src/db.ts'

describe('SSRF guard', () => {
  it('blocks private, loopback, metadata and tunnel ranges', () => {
    for (const ip of ['127.0.0.1', '10.1.2.3', '169.254.169.254', '192.168.1.1', '::1', '::ffff:127.0.0.1',
      '::7f00:1', 'fd00::1', 'fe80::1', '2002:7f00:1::', '2001:0:4136:e378::1', '64:ff9b:1::1', '192.88.99.1']) {
      expect(isPublicIp(ip), ip).toBe(false)
    }
  })
  it('allows public addresses', () => {
    for (const ip of ['8.8.8.8', '1.1.1.1', '2606:4700:4700::1111']) expect(isPublicIp(ip), ip).toBe(true)
  })
})

describe('job queue', () => {
  afterAll(() => sql`DELETE FROM jobs WHERE dedupe_key LIKE 'test:stale:%'`)

  it('fails a job whose worker died on its last attempt instead of requeueing it forever', async () => {
    const tag = `test:stale:${Date.now()}`
    await enqueue('recheck_case', { case_id: '00000000-0000-0000-0000-000000000000' }, { dedupeKey: tag, runAt: new Date(Date.now() + 3600_000) }) // never due: other test files drain the queue
    // Simulate a worker that claimed it on the 3rd attempt and died 20 minutes ago.
    await sql`UPDATE jobs SET status = 'running', attempts = 3, locked_at = now() - interval '20 minutes' WHERE dedupe_key = ${tag}`
    const reset = await resetStale()
    expect(reset.find((j) => j.payload.case_id && j.status === 'failed')).toBeTruthy()
    const [row] = await sql<{ status: string }[]>`SELECT status FROM jobs WHERE dedupe_key = ${tag}`
    expect(row!.status).toBe('failed')
    // And a job with attempts left goes back to the queue.
    await sql`UPDATE jobs SET status = 'running', attempts = 1, locked_at = now() - interval '20 minutes' WHERE dedupe_key = ${tag}`
    await resetStale()
    const [again] = await sql<{ status: string }[]>`SELECT status FROM jobs WHERE dedupe_key = ${tag}`
    expect(again!.status).toBe('queued')
  })
})
