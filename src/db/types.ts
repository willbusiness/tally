import type { DayKey, Season } from '../lib/day-engine'

/** One of the 2–4 things that make today a win. Lives only inside its day. */
export interface Condition {
  id: string
  text: string
  done: boolean
  doneAt?: number
}

/** The revealed challenge for a day. Unrevealed challenges are never persisted. */
export interface DayChallenge {
  challengeId: string
  text: string
  done: boolean
  doneAt?: number
  rerollUsed: boolean
}

/**
 * A day record exists only if the user acted on that day. Absent records are
 * blank days — structurally indistinguishable from days that never happened.
 */
export interface DayRecord {
  day: DayKey
  conditions: Condition[]
  challenge?: DayChallenge
  won: boolean
  wonAt?: number
  updatedAt: number
}

/** A captured item. The presence of a date is its "type". */
export interface Task {
  id: string
  title: string
  dueDate?: DayKey
  dueTime?: string // 'HH:mm'
  /** Weekday 0 (Mon) – 6 (Sun). When set, dueDate anchors the first occurrence. */
  repeatWeekly?: number
  done: boolean
  doneAt?: number
  /** For repeating tasks: the day keys whose occurrence was ticked. */
  completions?: DayKey[]
  createdAt: number
  updatedAt: number
  deletedAt?: number
}

export interface Challenge {
  id: string
  text: string
  active: boolean
  lastDrawnDay?: DayKey
  timesDrawn: number
  updatedAt: number
  deletedAt?: number
}

export interface Feed {
  id: string
  url: string
  label: string
  updatedAt: number
  deletedAt?: number
}

export interface Settings {
  id: 'singleton'
  timezone: string
  season?: Season
  theme: 'system' | 'dark' | 'light'
  updatedAt: number
}

/** Normalized calendar event as returned by the ICS function. */
export interface CalEvent {
  id: string
  title: string
  subtitle?: string
  start: string // ISO instant
  end?: string
  allDay: boolean
  /** All-day date for allDay events ('YYYY-MM-DD' in feed-local terms). */
  date?: DayKey
  kind: 'event' | 'deadline'
  feedId: string
}

export interface EventCache {
  fetchedAt: number
  events: CalEvent[]
}

/** Un-synced local state (device-only). */
export interface KV {
  key: string
  value: unknown
}
