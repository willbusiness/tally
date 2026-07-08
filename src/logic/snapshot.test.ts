import { describe, expect, it } from 'vitest'
import { mergeSnapshots, type Snapshot } from './snapshot'
import type { Task } from '../db/types'

function snap(over: Partial<Snapshot>): Snapshot {
  return {
    schemaVersion: 1,
    exportedAt: 0,
    days: [],
    tasks: [],
    challenges: [],
    feeds: [],
    settings: null,
    ...over,
  }
}

function task(id: string, updatedAt: number, over: Partial<Task> = {}): Task {
  return {
    id,
    title: `t-${id}-${updatedAt}`,
    done: false,
    createdAt: 0,
    updatedAt,
    ...over,
  }
}

describe('mergeSnapshots — last write wins, order-independent', () => {
  it('newer entity wins regardless of side', () => {
    const a = snap({ tasks: [task('1', 100)] })
    const b = snap({ tasks: [task('1', 200)] })
    expect(mergeSnapshots(a, b).tasks[0].updatedAt).toBe(200)
    expect(mergeSnapshots(b, a).tasks[0].updatedAt).toBe(200)
  })

  it('union of disjoint entities', () => {
    const a = snap({ tasks: [task('1', 100)] })
    const b = snap({ tasks: [task('2', 100)] })
    expect(mergeSnapshots(a, b).tasks).toHaveLength(2)
  })

  it('a newer tombstone beats an older live entity (delete survives sync)', () => {
    const live = snap({ tasks: [task('1', 100)] })
    const dead = snap({ tasks: [task('1', 200, { deletedAt: 200 })] })
    const merged = mergeSnapshots(live, dead)
    expect(merged.tasks[0].deletedAt).toBe(200)
  })

  it('day records merge by day key', () => {
    const a = snap({
      days: [{ day: '2026-07-08', conditions: [], won: false, updatedAt: 50 }],
    })
    const b = snap({
      days: [{ day: '2026-07-08', conditions: [], won: true, wonAt: 99, updatedAt: 99 }],
    })
    const merged = mergeSnapshots(a, b)
    expect(merged.days).toHaveLength(1)
    expect(merged.days[0].won).toBe(true)
  })

  it('merge is idempotent', () => {
    const a = snap({ tasks: [task('1', 100), task('2', 300)] })
    const b = snap({ tasks: [task('1', 200)] })
    const once = mergeSnapshots(a, b)
    const twice = mergeSnapshots(once, b)
    expect(twice.tasks.sort((x, y) => x.id.localeCompare(y.id))).toEqual(
      once.tasks.sort((x, y) => x.id.localeCompare(y.id)),
    )
  })
})
