/**
 * The app's verbs. Every mutation goes through here: local-first writes to
 * Dexie, `updatedAt` stamping for sync, and day-won recomputation in one
 * place. Nothing in the UI touches tables directly.
 */
import type { DayKey } from '../lib/day-engine'
import { db, newId, setKV } from './db'
import { drawChallenge } from '../logic/draw'
import type { DayRecord, Settings, Task } from './types'

export const MAX_CONDITIONS = 4

function markDirty() {
  // Sync client (phase 3) watches this to schedule a debounced push.
  void setKV('dirty', Date.now())
}

// ---------------------------------------------------------------------------
// Day records
// ---------------------------------------------------------------------------

function computeWon(rec: DayRecord): boolean {
  const total = rec.conditions.length + (rec.challenge ? 1 : 0)
  if (total === 0) return false
  return rec.conditions.every((c) => c.done) && (!rec.challenge || rec.challenge.done)
}

function finalize(rec: DayRecord): DayRecord {
  const wasWon = rec.won
  rec.won = computeWon(rec)
  if (rec.won && !wasWon) rec.wonAt = Date.now()
  if (!rec.won) rec.wonAt = undefined
  rec.updatedAt = Date.now()
  return rec
}

async function withDay(day: DayKey, fn: (rec: DayRecord) => void | Promise<void>) {
  await db.transaction('rw', db.days, db.challenges, db.kv, async () => {
    const rec: DayRecord = (await db.days.get(day)) ?? {
      day,
      conditions: [],
      won: false,
      updatedAt: Date.now(),
    }
    await fn(rec)
    await db.days.put(finalize(rec))
  })
  markDirty()
}

export async function addCondition(day: DayKey, text: string): Promise<void> {
  const trimmed = text.trim()
  if (!trimmed) return
  await withDay(day, (rec) => {
    if (rec.conditions.length >= MAX_CONDITIONS) return
    rec.conditions.push({ id: newId(), text: trimmed, done: false })
  })
}

export async function editCondition(day: DayKey, id: string, text: string): Promise<void> {
  await withDay(day, (rec) => {
    const c = rec.conditions.find((c) => c.id === id)
    if (c) c.text = text.trim()
  })
}

export async function removeCondition(day: DayKey, id: string): Promise<void> {
  await withDay(day, (rec) => {
    rec.conditions = rec.conditions.filter((c) => c.id !== id)
  })
}

export async function toggleCondition(day: DayKey, id: string): Promise<void> {
  await withDay(day, (rec) => {
    const c = rec.conditions.find((c) => c.id === id)
    if (!c) return
    c.done = !c.done
    c.doneAt = c.done ? Date.now() : undefined
  })
}

/** Reveal draws the challenge — an unrevealed challenge is never persisted. */
export async function revealChallenge(day: DayKey): Promise<void> {
  await withDay(day, async (rec) => {
    if (rec.challenge) return
    const drawn = await drawChallenge(day, 0)
    if (!drawn) return
    rec.challenge = { challengeId: drawn.id, text: drawn.text, done: false, rerollUsed: false }
    await db.challenges.update(drawn.id, {
      lastDrawnDay: day,
      timesDrawn: drawn.timesDrawn + 1,
      updatedAt: Date.now(),
    })
  })
}

export async function rerollChallenge(day: DayKey): Promise<void> {
  await withDay(day, async (rec) => {
    if (!rec.challenge || rec.challenge.rerollUsed || rec.challenge.done) return
    const drawn = await drawChallenge(day, 1, rec.challenge.challengeId)
    if (!drawn) return
    rec.challenge = { challengeId: drawn.id, text: drawn.text, done: false, rerollUsed: true }
    await db.challenges.update(drawn.id, {
      lastDrawnDay: day,
      timesDrawn: drawn.timesDrawn + 1,
      updatedAt: Date.now(),
    })
  })
}

export async function toggleChallenge(day: DayKey): Promise<void> {
  await withDay(day, (rec) => {
    if (!rec.challenge) return
    rec.challenge.done = !rec.challenge.done
    rec.challenge.doneAt = rec.challenge.done ? Date.now() : undefined
  })
}

// ---------------------------------------------------------------------------
// Tasks (capture)
// ---------------------------------------------------------------------------

export interface CaptureInput {
  title: string
  dueDate?: DayKey
  dueTime?: string
  repeatWeekly?: number
}

export async function addTask(input: CaptureInput): Promise<void> {
  const title = input.title.trim()
  if (!title) return
  const now = Date.now()
  await db.tasks.add({
    id: newId(),
    title,
    dueDate: input.dueDate,
    dueTime: input.dueDate ? input.dueTime : undefined,
    repeatWeekly: input.repeatWeekly,
    done: false,
    createdAt: now,
    updatedAt: now,
  })
  markDirty()
}

/** Tick a task; for repeating tasks, tick the given day's occurrence. */
export async function toggleTask(id: string, occurrence?: DayKey): Promise<void> {
  await db.transaction('rw', db.tasks, db.kv, async () => {
    const t = await db.tasks.get(id)
    if (!t) return
    const now = Date.now()
    if (t.repeatWeekly !== undefined && occurrence) {
      const completions = new Set(t.completions ?? [])
      if (completions.has(occurrence)) completions.delete(occurrence)
      else completions.add(occurrence)
      await db.tasks.update(id, { completions: [...completions], updatedAt: now })
    } else {
      await db.tasks.update(id, {
        done: !t.done,
        doneAt: t.done ? undefined : now,
        updatedAt: now,
      })
    }
  })
  markDirty()
}

export async function deleteTask(id: string): Promise<void> {
  const now = Date.now()
  await db.tasks.update(id, { deletedAt: now, updatedAt: now })
  markDirty()
}

// ---------------------------------------------------------------------------
// Challenge bank
// ---------------------------------------------------------------------------

export async function addChallenges(texts: string[]): Promise<void> {
  const now = Date.now()
  const rows = texts
    .map((t) => t.trim())
    .filter(Boolean)
    .map((text) => ({ id: newId(), text, active: true, timesDrawn: 0, updatedAt: now }))
  if (rows.length) {
    await db.challenges.bulkAdd(rows)
    markDirty()
  }
}

export async function updateChallenge(
  id: string,
  patch: Partial<Pick<import('./types').Challenge, 'text' | 'active'>>,
): Promise<void> {
  await db.challenges.update(id, { ...patch, updatedAt: Date.now() })
  markDirty()
}

export async function deleteChallenge(id: string): Promise<void> {
  const now = Date.now()
  await db.challenges.update(id, { deletedAt: now, updatedAt: now })
  markDirty()
}

// ---------------------------------------------------------------------------
// Feeds + settings
// ---------------------------------------------------------------------------

export async function addFeed(url: string, label: string): Promise<void> {
  const trimmed = url.trim()
  if (!trimmed) return
  const now = Date.now()
  await db.feeds.add({ id: newId(), url: trimmed, label: label.trim(), updatedAt: now })
  markDirty()
}

export async function deleteFeed(id: string): Promise<void> {
  const now = Date.now()
  await db.feeds.update(id, { deletedAt: now, updatedAt: now })
  markDirty()
}

export async function updateSettings(
  patch: Partial<Omit<Settings, 'id' | 'updatedAt'>>,
): Promise<void> {
  await db.settings.update('singleton', { ...patch, updatedAt: Date.now() })
  markDirty()
}

// ---------------------------------------------------------------------------
// Task occurrence helpers (virtual expansion of weekly repeats)
// ---------------------------------------------------------------------------

export function occursOn(task: Task, day: DayKey, weekday: number): boolean {
  if (task.deletedAt) return false
  if (task.repeatWeekly !== undefined) {
    if (task.repeatWeekly !== weekday) return false
    return !task.dueDate || task.dueDate <= day
  }
  return task.dueDate === day
}

export function isTaskDone(task: Task, day?: DayKey): boolean {
  if (task.repeatWeekly !== undefined && day) return (task.completions ?? []).includes(day)
  return task.done
}
