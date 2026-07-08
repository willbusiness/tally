/**
 * Snapshot + merge: one JSON blob of everything the user owns. Used by
 * export/import and by the Supabase backup mirror. Merge is per-entity
 * last-write-wins on updatedAt, with tombstones — order-independent, so the
 * same code path serves file import and cloud sync.
 */
import { db } from '../db/db'
import type { Challenge, DayRecord, Feed, Settings, Task } from '../db/types'

export interface Snapshot {
  schemaVersion: 1
  exportedAt: number
  days: DayRecord[]
  tasks: Task[]
  challenges: Challenge[]
  feeds: Feed[]
  settings: Settings | null
}

export async function takeSnapshot(): Promise<Snapshot> {
  return {
    schemaVersion: 1,
    exportedAt: Date.now(),
    days: await db.days.toArray(),
    tasks: await db.tasks.toArray(),
    challenges: await db.challenges.toArray(),
    feeds: await db.feeds.toArray(),
    settings: (await db.settings.get('singleton')) ?? null,
  }
}

function newerOf<T extends { updatedAt: number }>(a: T | undefined, b: T | undefined): T {
  if (!a) return b!
  if (!b) return a
  return b.updatedAt > a.updatedAt ? b : a
}

function mergeById<T extends { updatedAt: number }>(
  local: T[],
  remote: T[],
  key: (t: T) => string,
): T[] {
  const map = new Map<string, T>()
  for (const t of local) map.set(key(t), t)
  for (const t of remote) map.set(key(t), newerOf(map.get(key(t)), t))
  return [...map.values()]
}

export function mergeSnapshots(local: Snapshot, remote: Snapshot): Snapshot {
  return {
    schemaVersion: 1,
    exportedAt: Date.now(),
    days: mergeById(local.days, remote.days, (d) => d.day),
    tasks: mergeById(local.tasks, remote.tasks, (t) => t.id),
    challenges: mergeById(local.challenges, remote.challenges, (c) => c.id),
    feeds: mergeById(local.feeds, remote.feeds, (f) => f.id),
    settings:
      local.settings && remote.settings
        ? newerOf(local.settings, remote.settings)
        : (remote.settings ?? local.settings),
  }
}

/** Merge a foreign snapshot into the local DB (import or cloud pull). */
export async function applySnapshot(remote: Snapshot): Promise<void> {
  const local = await takeSnapshot()
  const merged = mergeSnapshots(local, remote)
  await db.transaction('rw', [db.days, db.tasks, db.challenges, db.feeds, db.settings], async () => {
    await db.days.bulkPut(merged.days)
    await db.tasks.bulkPut(merged.tasks)
    await db.challenges.bulkPut(merged.challenges)
    await db.feeds.bulkPut(merged.feeds)
    if (merged.settings) await db.settings.put(merged.settings)
  })
}

export function isSnapshot(x: unknown): x is Snapshot {
  const s = x as Snapshot
  return (
    !!s &&
    s.schemaVersion === 1 &&
    Array.isArray(s.days) &&
    Array.isArray(s.tasks) &&
    Array.isArray(s.challenges) &&
    Array.isArray(s.feeds)
  )
}

export async function downloadExport(): Promise<void> {
  const snap = await takeSnapshot()
  const blob = new Blob([JSON.stringify(snap, null, 2)], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = `tally-backup-${new Date().toISOString().slice(0, 10)}.json`
  a.click()
  URL.revokeObjectURL(url)
}
