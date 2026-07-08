/**
 * Today — the home surface. Assembled before the user arrives: schedule from
 * calendars, the loadout, the challenge. Day-won is one restrained moment.
 */
import { useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../db/db'
import {
  addDays,
  formatDay,
  hourNow,
  isEveningOf,
  seasonWeekOf,
  weekdayOf,
  type DayKey,
} from '../lib/day-engine'
import {
  eventsOn,
  tasksOn,
  useCalendarSignals,
  useDayRecord,
  useEventCache,
  useReturning,
  useSettings,
  useTasks,
} from '../hooks'
import { coachLine, TOMORROW_SET_LINE } from '../logic/voice'
import { Loadout } from './Loadout'
import { ChallengeCard } from './ChallengeCard'
import { Schedule } from './Schedule'
import { Sheet } from './Sheet'
import { Odometer } from './Odometer'
import { hapticTick } from '../lib/haptics'

interface Props {
  day: DayKey
  wins: number
  onOpenLedger: () => void
  onOpenSettings: () => void
}

export function Today({ day, wins, onOpenLedger, onOpenSettings }: Props) {
  const reduced = useReducedMotion()
  const record = useDayRecord(day)
  const settings = useSettings()
  const tasks = useTasks() ?? []
  const cache = useEventCache()
  const returning = useReturning(day)
  const signals = useCalendarSignals(day)
  const bankEmpty =
    useLiveQuery(() => db.challenges.filter((c) => c.active && !c.deletedAt).count(), []) === 0
  const feeds = useLiveQuery(() => db.feeds.filter((f) => !f.deletedAt).toArray(), []) ?? []

  const [tomorrowOpen, setTomorrowOpen] = useState(false)
  const tomorrow = addDays(day, 1)
  const tomorrowRecord = useDayRecord(tomorrow)

  // Day-won bloom: only on the transition, only once, only in-session.
  const [justWon, setJustWon] = useState(false)
  const prevWon = useRef<boolean | undefined>(undefined)
  useEffect(() => {
    if (record === undefined) return
    const won = record?.won ?? false
    const was = prevWon.current
    prevWon.current = won
    if (was === false && won) {
      setJustWon(true)
      hapticTick()
      const t = setTimeout(() => setJustWon(false), 2000)
      return () => clearTimeout(t)
    }
  }, [record])
  useEffect(() => {
    prevWon.current = undefined
  }, [day])

  if (record === undefined) return <div className="surface" />

  const conditions = record?.conditions ?? []
  const challenge = record?.challenge
  const won = record?.won ?? false
  const doneCount = conditions.filter((c) => c.done).length + (challenge?.done ? 1 : 0)
  const totalCount = conditions.length + (challenge ? 1 : 0)
  const remaining = totalCount - doneCount

  const events = eventsOn(cache?.events ?? [], day)
  const dayTasks = tasksOn(tasks, day)

  const season = settings?.season
  const week = season ? seasonWeekOf(day, season) : null

  const line = coachLine({
    day,
    hour: hourNow(),
    weekday: weekdayOf(day),
    conditionCount: conditions.length,
    remaining,
    won,
    returning,
    deadlineSoon: signals.deadlineSoon,
    bigWeek: signals.bigWeek,
    eventCount: events.length,
    challengeRevealed: !!challenge,
  })

  const staleHours = cache && cache.fetchedAt > 0 ? (Date.now() - cache.fetchedAt) / 3.6e6 : 0

  return (
    <div className="surface today">
      <AnimatePresence>
        {justWon && !reduced && (
          <motion.div
            className="won-bloom"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.9, ease: 'easeOut' }}
          />
        )}
      </AnimatePresence>

      <header className="today-head">
        <div className="today-topline">
          <span className="label">
            {week?.isBreak
              ? `${season!.name} · break`
              : week?.week
                ? `${season!.name} · week ${week.week} of ${week.total}`
                : formatDay(day, 'month')}
          </span>
          <button
            className="wins-chip"
            onClick={onOpenLedger}
            aria-label={`${wins} days won — open the ledger`}
          >
            <Odometer value={wins} minDigits={2} />
            <span className="label">won</span>
          </button>
        </div>
        <div className="today-dateline">
          <h1 className="today-date">{formatDay(day, 'full')}</h1>
          <AnimatePresence>
            {won && (
              <motion.span
                className="won-stamp label"
                initial={reduced ? { opacity: 0 } : { scale: 1.6, opacity: 0, rotate: -6 }}
                animate={{ scale: 1, opacity: 1, rotate: -3 }}
                exit={{ opacity: 0 }}
                transition={{ type: 'spring', stiffness: 320, damping: 18 }}
              >
                day won
              </motion.span>
            )}
          </AnimatePresence>
        </div>
        <p className="voice today-voice" key={line}>
          {line}
        </p>
      </header>

      <section className="block">
        <div className="block-head">
          <span className="label">On today</span>
          {feeds.length > 0 && staleHours > 3 && (
            <span className="label sched-stale">updated {Math.round(staleHours)}h ago</span>
          )}
        </div>
        <Schedule
          day={day}
          events={events}
          tasks={dayTasks}
          hasFeeds={feeds.length > 0}
          onOpenSettings={onOpenSettings}
        />
      </section>

      <section className="block">
        <div className="block-head">
          <span className="label">Win conditions</span>
          {totalCount > 0 && (
            <span className={`num block-count ${won ? 'is-won' : ''}`}>
              {doneCount}/{totalCount}
            </span>
          )}
        </div>
        <Loadout day={day} record={record} />
        <ChallengeCard day={day} record={record} bankEmpty={!!bankEmpty} />
      </section>

      {isEveningOf(day) && (
        <button className="tomorrow-link label" onClick={() => setTomorrowOpen(true)}>
          {(tomorrowRecord?.conditions.length ?? 0) > 0
            ? 'Tomorrow’s set ›'
            : 'Set tomorrow’s loadout ›'}
        </button>
      )}

      <button className="adjust-link label" onClick={onOpenSettings}>
        adjust
      </button>

      <Sheet
        open={tomorrowOpen}
        onClose={() => setTomorrowOpen(false)}
        label={`Tomorrow — ${formatDay(tomorrow, 'short')}`}
      >
        <Loadout day={tomorrow} record={tomorrowRecord ?? null} composeOnly />
        {(tomorrowRecord?.conditions.length ?? 0) > 0 && (
          <p className="voice sheet-voice">{TOMORROW_SET_LINE}</p>
        )}
      </Sheet>
    </div>
  )
}
