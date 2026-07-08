import Dexie, { type EntityTable } from 'dexie'
import type { Challenge, DayRecord, Feed, KV, Settings, Task } from './types'
import { seedChallenges } from './seed'

export const db = new Dexie('tally') as Dexie & {
  days: EntityTable<DayRecord, 'day'>
  tasks: EntityTable<Task, 'id'>
  challenges: EntityTable<Challenge, 'id'>
  feeds: EntityTable<Feed, 'id'>
  settings: EntityTable<Settings, 'id'>
  kv: EntityTable<KV, 'key'>
}

db.version(1).stores({
  days: 'day',
  tasks: 'id, dueDate',
  challenges: 'id',
  feeds: 'id',
  settings: 'id',
  kv: 'key',
})

db.on('populate', () => {
  const now = Date.now()
  db.challenges.bulkAdd(
    seedChallenges.map((text, i) => ({
      id: `seed-${i}`,
      text,
      active: true,
      timesDrawn: 0,
      updatedAt: now,
    })),
  )
  db.settings.add({
    id: 'singleton',
    timezone: 'Australia/Sydney',
    theme: 'system',
    updatedAt: now,
  })
})

export function newId(): string {
  return crypto.randomUUID()
}

export async function getKV<T>(key: string): Promise<T | undefined> {
  const row = await db.kv.get(key)
  return row?.value as T | undefined
}

export async function setKV(key: string, value: unknown): Promise<void> {
  await db.kv.put({ key, value })
}
