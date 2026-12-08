/**
 * Legal identity for notices. Stored only in this browser (IndexedDB) and never sent to Shield's server:
 * the server keeps the notice template with {{PLACEHOLDERS}} and the browser fills them for copy/mailto.
 */
export type Identity = { name: string; address: string; email: string; phone: string; signature: string }

const DB = 'shield-local'
const STORE = 'kv'

// Scoped to the signed-in account so a shared browser never fills one user's notice with another's details.
let owner = ''
export const setIdentityOwner = (userId: string) => { owner = userId }
const key = () => `identity:${owner}`

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const r = indexedDB.open(DB, 1)
    r.onupgradeneeded = () => r.result.createObjectStore(STORE)
    r.onsuccess = () => resolve(r.result)
    r.onerror = () => reject(r.error)
  })
}

export async function loadIdentity(): Promise<Identity | null> {
  const db = await open()
  return new Promise((resolve, reject) => {
    const r = db.transaction(STORE).objectStore(STORE).get(key())
    r.onsuccess = () => resolve((r.result as Identity | undefined) ?? null)
    r.onerror = () => reject(r.error)
  })
}

export async function saveIdentity(v: Identity): Promise<void> {
  const db = await open()
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, 'readwrite')
    tx.objectStore(STORE).put(v, key())
    tx.oncomplete = () => resolve()
    tx.onerror = () => reject(tx.error)
  })
}

/** Sign-out and account deletion: forget this account's details in this browser. */
export async function clearIdentity(): Promise<void> {
  const db = await open()
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, 'readwrite')
    tx.objectStore(STORE).delete(key())
    tx.oncomplete = () => resolve()
    tx.onerror = () => reject(tx.error)
  })
}

export function fillNotice(template: string, id: Identity | null, on: Date = new Date()): string {
  const date = on.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })
  return template
    .replaceAll('{{NAME}}', id?.name || '[Your full legal name]')
    .replaceAll('{{ADDRESS}}', id?.address || '[Your postal address]')
    .replaceAll('{{EMAIL}}', id?.email || '[Your email]')
    // Phone is optional: once the required details are in, an empty phone drops its line.
    .replace(/^\{\{PHONE\}\}\n/m, identityComplete(id) && !id?.phone ? '' : '{{PHONE}}\n')
    .replaceAll('{{PHONE}}', id?.phone || '[Your phone]')
    .replaceAll('{{SIGNATURE}}', id?.signature || id?.name || '[Your name as signature]')
    .replaceAll('{{DATE}}', date)
}

export const identityComplete = (id: Identity | null) => Boolean(id?.name && id.address && id.email)
