import { useEffect, useMemo, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db, getKV, setKV } from './db/db'
import type { CalEvent, DayRecord, EventCache, Settings, Task } from './db/types'
import {
  addDays,
  daysBetween,
  eventDayKey,
  todayKey,
  weekdayOf,
  type DayKey,
} from './lib/day-engine'
import { occursOn } from './db/mutations'

/** The current app-day, live across the 3am rollover and app foregrounding. */
export function useAppDay(): DayKey {
  const [day, setDay] = useState<DayKey>(() => todayKey())
  useEffect(() => {
    const check = () => setDay(todayKey())
    const iv = setInterval(check, 30_000)
    document.addEventListener('visibilitychange', check)
    window.addEventListener('focus', check)
    return () => {
      clearInterval(iv)
      document.removeEventListener('visibilitychange', check)
      window.removeEventListener('focus', check)
    }
  }, [])
  return day
}

/**
 * True on the first open after 4+ absent days. Used ONLY to pick a warm
 * voice line ("Back again. Good.") — never to reference the gap itself.
 */
export function useReturning(day: DayKey): boolean {
  const [returning, setReturning] = useState(false)
  useEffect(() => {
    let cancelled = false
    void (async () => {
      const last = await getKV<DayKey>('lastOpenedDay')
      if (!cancelled && last && daysBetween(last, day) >= 4) setReturning(true)
      await setKV('lastOpenedDay', day)
    })()
    return () => {
      cancelled = true
    }
  }, [day])
  return returning
}

export function useSettings(): Settings | undefined {
  return useLiveQuery(() => db.settings.get('singleton'), [])
}

export function useDayRecord(day: DayKey): DayRecord | undefined | null {
  // null = loaded and absent; undefined = still loading
  return useLiveQuery(async () => (await db.days.get(day)) ?? null, [day])
}

export function useLifetimeWins(): number | undefined {
  return useLiveQuery(() => db.days.filter((d) => d.won).count(), [])
}

export function useTasks(): Task[] | undefined {
  return useLiveQuery(() => db.tasks.filter((t) => !t.deletedAt).toArray(), [])
}

export function useEventCache(): EventCache | undefined {
  return useLiveQuery(async () => {
    const row = await db.kv.get('eventCache')
    return (row?.value as EventCache | undefined) ?? { fetchedAt: 0, events: [] }
  }, [])
}

/** Calendar events landing on a given app-day. */
export function eventsOn(events: CalEvent[], day: DayKey): CalEvent[] {
  return events
    .filter((e) => (e.allDay ? e.date === day : eventDayKey(e.start) === day))
    .sort((a, b) => (a.allDay === b.allDay ? a.start.localeCompare(b.start) : a.allDay ? -1 : 1))
}

/** Tasks due on a given app-day (including weekly-repeat occurrences). */
export function tasksOn(tasks: Task[], day: DayKey): Task[] {
  const wd = weekdayOf(day)
  return tasks.filter((t) => occursOn(t, day, wd))
}

/** Voice-context signals derived from the calendar. */
export function useCalendarSignals(day: DayKey) {
  const cache = useEventCache()
  return useMemo(() => {
    const events = cache?.events ?? []
    const today = eventsOn(events, day)
    const horizon2 = [day, ...[1, 2].map((n) => addDays(day, n))]
    const week = Array.from({ length: 7 }, (_, i) => addDays(day, i))
    const deadlines = events.filter((e) => e.kind === 'deadline')
    return {
      eventCount: today.length,
      deadlineSoon: deadlines.some((e) =>
        horizon2.includes(e.allDay ? (e.date ?? '') : eventDayKey(e.start)),
      ),
      bigWeek:
        deadlines.filter((e) => week.includes(e.allDay ? (e.date ?? '') : eventDayKey(e.start)))
          .length >= 3,
    }
  }, [cache, day])
}
