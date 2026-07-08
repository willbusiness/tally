/**
 * The day engine. The ONLY module allowed to reason about dates and the
 * app-day boundary. Everything else deals in DayKey strings.
 *
 * An app-day runs from 03:00 to 02:59:59 local wall-clock time: ticking the
 * last win condition at 12:30am still counts for the day that just "ended"
 * at midnight. Wall-clock semantics (not instant arithmetic) so DST
 * transitions can never shift the boundary.
 */

export const DAY_START_HOUR = 3
export const DEFAULT_TIMEZONE = 'Australia/Sydney'

let timezone = DEFAULT_TIMEZONE

export function configureDayEngine(opts: { timezone?: string }) {
  if (opts.timezone) timezone = opts.timezone
}

/** 'YYYY-MM-DD' — the calendar date an app-day is filed under. */
export type DayKey = string

// ---------------------------------------------------------------------------
// Wall clock
// ---------------------------------------------------------------------------

const fmtCache = new Map<string, Intl.DateTimeFormat>()

function zoneFormatter(tz: string): Intl.DateTimeFormat {
  let f = fmtCache.get(tz)
  if (!f) {
    f = new Intl.DateTimeFormat('en-CA', {
      timeZone: tz,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    })
    fmtCache.set(tz, f)
  }
  return f
}

export interface WallClock {
  year: number
  month: number // 1-12
  day: number // 1-31
  hour: number // 0-23
  minute: number
}

export function wallClock(instant: Date = new Date(), tz: string = timezone): WallClock {
  const parts = zoneFormatter(tz).formatToParts(instant)
  const get = (type: string) => Number(parts.find((p) => p.type === type)?.value)
  return {
    year: get('year'),
    month: get('month'),
    day: get('day'),
    hour: get('hour'),
    minute: get('minute'),
  }
}

// ---------------------------------------------------------------------------
// DayKey construction and arithmetic (pure calendar math, timezone-free)
// ---------------------------------------------------------------------------

function pad(n: number): string {
  return n < 10 ? `0${n}` : String(n)
}

export function makeKey(year: number, month: number, day: number): DayKey {
  return `${year}-${pad(month)}-${pad(day)}`
}

export function parseKey(key: DayKey): { year: number; month: number; day: number } {
  return {
    year: Number(key.slice(0, 4)),
    month: Number(key.slice(5, 7)),
    day: Number(key.slice(8, 10)),
  }
}

/** A Date pinned to noon UTC of the key's date — safe for Intl display formatting. */
export function keyToNoonUTC(key: DayKey): Date {
  const { year, month, day } = parseKey(key)
  return new Date(Date.UTC(year, month - 1, day, 12))
}

export function addDays(key: DayKey, n: number): DayKey {
  const { year, month, day } = parseKey(key)
  const d = new Date(Date.UTC(year, month - 1, day + n, 12))
  return makeKey(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate())
}

/** Calendar days from a to b (positive when b is after a). */
export function daysBetween(a: DayKey, b: DayKey): number {
  return Math.round((keyToNoonUTC(b).getTime() - keyToNoonUTC(a).getTime()) / 86_400_000)
}

/** ISO weekday of a key: 0 = Monday … 6 = Sunday. */
export function weekdayOf(key: DayKey): number {
  return (keyToNoonUTC(key).getUTCDay() + 6) % 7
}

/** The Monday of the week containing this key. */
export function mondayOf(key: DayKey): DayKey {
  return addDays(key, -weekdayOf(key))
}

// ---------------------------------------------------------------------------
// The app-day
// ---------------------------------------------------------------------------

/** The app-day an instant belongs to. Before 3am, it is still "yesterday". */
export function appDayOf(instant: Date = new Date(), tz: string = timezone): DayKey {
  const w = wallClock(instant, tz)
  const key = makeKey(w.year, w.month, w.day)
  return w.hour < DAY_START_HOUR ? addDays(key, -1) : key
}

/** Today's app-day. */
export function todayKey(): DayKey {
  return appDayOf()
}

/** True in the 9pm–3am window where "set tomorrow's loadout" makes sense. */
export function isEveningOf(day: DayKey, instant: Date = new Date(), tz: string = timezone): boolean {
  if (appDayOf(instant, tz) !== day) return false
  const w = wallClock(instant, tz)
  return w.hour >= 21 || w.hour < DAY_START_HOUR
}

/** Wall-clock hour within the current app-day context (for voice selection). */
export function hourNow(instant: Date = new Date(), tz: string = timezone): number {
  return wallClock(instant, tz).hour
}

/** The app-day a calendar event (ISO instant) lands on — a 1am gig belongs to the night before. */
export function eventDayKey(startIso: string, tz: string = timezone): DayKey {
  return appDayOf(new Date(startIso), tz)
}

// ---------------------------------------------------------------------------
// Display formatting
// ---------------------------------------------------------------------------

export function formatDay(
  key: DayKey,
  style: 'full' | 'weekday' | 'short' | 'month' | 'daynum' = 'full',
): string {
  const d = keyToNoonUTC(key)
  const opt: Intl.DateTimeFormatOptions = { timeZone: 'UTC' }
  switch (style) {
    case 'full':
      Object.assign(opt, { weekday: 'long', day: 'numeric', month: 'long' })
      break
    case 'weekday':
      Object.assign(opt, { weekday: 'long' })
      break
    case 'short':
      Object.assign(opt, { weekday: 'short', day: 'numeric', month: 'short' })
      break
    case 'month':
      Object.assign(opt, { month: 'long' })
      break
    case 'daynum':
      Object.assign(opt, { day: 'numeric' })
      break
  }
  return new Intl.DateTimeFormat('en-AU', opt).format(d)
}

/** "9:05 am" for an event instant, in app timezone. */
export function formatTime(iso: string, tz: string = timezone): string {
  return new Intl.DateTimeFormat('en-AU', {
    timeZone: tz,
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  })
    .format(new Date(iso))
    .replace(/\s/g, '')
    .replace(/([ap]m)/i, ' $1')
}

// ---------------------------------------------------------------------------
// Seasons — optional framing ("Semester 2 · Week 4 of 13")
// ---------------------------------------------------------------------------

export interface Season {
  name: string
  start: DayKey
  end: DayKey
  breaks: { start: DayKey; end: DayKey }[]
}

export interface SeasonWeek {
  /** 1-based teaching-week number; undefined during a break week. */
  week?: number
  /** Total counted (non-break) weeks in the season. */
  total: number
  isBreak: boolean
}

function weekIsBreak(monday: DayKey, season: Season): boolean {
  // A week is a break week when its Monday falls inside any break range.
  return season.breaks.some((b) => monday >= mondayOf(b.start) && monday <= b.end)
}

/** Where a day sits inside a season, or null when outside it. */
export function seasonWeekOf(key: DayKey, season: Season): SeasonWeek | null {
  if (key < season.start || key > season.end) return null
  const firstMonday = mondayOf(season.start)
  const lastMonday = mondayOf(season.end)
  let total = 0
  let week: number | undefined
  let isBreak = false
  const target = mondayOf(key)
  for (let m = firstMonday; m <= lastMonday; m = addDays(m, 7)) {
    const brk = weekIsBreak(m, season)
    if (!brk) total += 1
    if (m === target) {
      isBreak = brk
      if (!brk) week = total
    }
  }
  return { week, total, isBreak }
}

// ---------------------------------------------------------------------------
// Deterministic per-day hash (voice rotation etc.)
// ---------------------------------------------------------------------------

export function dayHash(key: DayKey, salt = 0): number {
  let h = 2166136261 ^ salt
  for (let i = 0; i < key.length; i++) {
    h ^= key.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  return h >>> 0
}
