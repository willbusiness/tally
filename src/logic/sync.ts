/**
 * Backup sync — the durability guarantee, with no accounts. A long random
 * sync code is the identity: save it once (Notes, password manager) and the
 * data survives anything, including a fresh phone. The device stays
 * authoritative; the cloud row is a mirror, merged LWW both ways.
 */
import { liveQuery } from 'dexie'
import { db, getKV, setKV } from '../db/db'
import { applySnapshot, isSnapshot, takeSnapshot, type Snapshot } from './snapshot'

const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL as string | undefined
const SUPABASE_ANON_KEY = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined

export function syncConfigured(): boolean {
  return Boolean(SUPABASE_URL && SUPABASE_ANON_KEY)
}

// ---------------------------------------------------------------------------
// Sync code
// ---------------------------------------------------------------------------

// Unambiguous lowercase alphanumerics (no 0/o/1/l), 25 chars ≈ 124 bits.
const ALPHABET = '23456789abcdefghjkmnpqrstuvwxyz'

export function generateSyncCode(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(25))
  let raw = ''
  for (const b of bytes) raw += ALPHABET[b % ALPHABET.length]
  return `tally-${raw.match(/.{5}/g)!.join('-')}`
}

export function looksLikeSyncCode(s: string): boolean {
  return /^tally(-[a-z0-9]{5}){5}$/.test(s.trim().toLowerCase())
}

// ---------------------------------------------------------------------------
// Status (small pub/sub so BackupSection can re-render)
// ---------------------------------------------------------------------------

export interface SyncState {
  configured: boolean
  attached: boolean
  code?: string
  lastSyncAt?: number
  syncing: boolean
}

let state: SyncState = { configured: syncConfigured(), attached: false, syncing: false }
const listeners = new Set<() => void>()

function setState(patch: Partial<SyncState>) {
  state = { ...state, ...patch }
  listeners.forEach((l) => l())
}

export function getSyncState(): SyncState {
  return state
}

export function subscribeSync(fn: () => void): () => void {
  listeners.add(fn)
  return () => listeners.delete(fn)
}

// ---------------------------------------------------------------------------
// Endpoint
// ---------------------------------------------------------------------------

async function call(op: 'pull' | 'push', key: string, blob?: Snapshot): Promise<unknown> {
  const res = await fetch(`${SUPABASE_URL}/functions/v1/sync`, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      apikey: SUPABASE_ANON_KEY!,
      authorization: `Bearer ${SUPABASE_ANON_KEY!}`,
    },
    body: JSON.stringify({ op, key, blob }),
    signal: AbortSignal.timeout(15_000),
  })
  if (!res.ok) throw new Error(`sync ${op} failed: ${res.status}`)
  return res.json()
}

// ---------------------------------------------------------------------------
// Attach / restore / detach
// ---------------------------------------------------------------------------

/** Turn backup on for the first time: mint a code, push everything. */
export async function enableBackup(): Promise<string> {
  const code = generateSyncCode()
  await setKV('syncCode', code)
  setState({ attached: true, code })
  await syncNow()
  return code
}

/** Restore/attach with an existing code: pull + merge, then keep mirroring. */
export async function restoreBackup(codeInput: string): Promise<{ ok: boolean; error?: string }> {
  const code = codeInput.trim().toLowerCase()
  if (!looksLikeSyncCode(code)) return { ok: false, error: 'That doesn’t look like a Tally code.' }
  try {
    const data = (await call('pull', code)) as { blob: unknown }
    if (data.blob !== null && !isSnapshot(data.blob)) {
      return { ok: false, error: 'That code’s backup looks damaged.' }
    }
    await setKV('syncCode', code)
    setState({ attached: true, code })
    if (data.blob) await applySnapshot(data.blob as Snapshot)
    await syncNow()
    return { ok: true }
  } catch {
    return { ok: false, error: 'Couldn’t reach the backup. Try again in a bit.' }
  }
}

export async function detachBackup(): Promise<void> {
  await setKV('syncCode', undefined)
  setState({ attached: false, code: undefined })
}

// ---------------------------------------------------------------------------
// The sync itself: pull → merge → push. Convergent because merge is LWW.
// ---------------------------------------------------------------------------

let syncInFlight: Promise<void> | null = null

export function syncNow(): Promise<void> {
  if (syncInFlight) return syncInFlight
  syncInFlight = doSync().finally(() => {
    syncInFlight = null
  })
  return syncInFlight
}

async function doSync(): Promise<void> {
  if (!syncConfigured() || !navigator.onLine) return
  const code = await getKV<string>('syncCode')
  if (!code) return
  setState({ attached: true, code, syncing: true })
  try {
    const data = (await call('pull', code)) as { blob: unknown }
    if (data.blob && isSnapshot(data.blob)) {
      await applySnapshot(data.blob as Snapshot)
    }
    const merged = await takeSnapshot()
    await call('push', code, merged)
    await setKV('lastSyncAt', Date.now())
    setState({ lastSyncAt: Date.now() })
  } catch {
    // offline or flaky — next open / next change tries again, silently
  } finally {
    setState({ syncing: false })
  }
}

// ---------------------------------------------------------------------------
// Lifecycle: pull on launch, debounced push on change, push on background.
// ---------------------------------------------------------------------------

let started = false

export function initSync(): void {
  if (started || !syncConfigured()) return
  started = true

  void (async () => {
    const [last, code] = await Promise.all([
      getKV<number>('lastSyncAt'),
      getKV<string>('syncCode'),
    ])
    if (code) setState({ attached: true, code, lastSyncAt: last })
    await syncNow()
  })()

  // Debounced push whenever mutations mark the store dirty.
  let timer: ReturnType<typeof setTimeout> | undefined
  liveQuery(() => db.kv.get('dirty')).subscribe({
    next: (row) => {
      if (!row) return
      clearTimeout(timer)
      timer = setTimeout(() => void syncNow(), 2500)
    },
  })

  document.addEventListener('visibilitychange', () => void syncNow())
  window.addEventListener('online', () => void syncNow())
}
