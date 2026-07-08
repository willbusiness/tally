/**
 * Upcoming — the permanent answer to "what's due, what's next".
 * Everything dated in order, undated below. Past-due gets one quiet grey
 * label at most; never red, never a pile.
 */
import { Fragment } from 'react'
import type { CalEvent, Task } from '../db/types'
import {
  addDays,
  daysBetween,
  eventDayKey,
  formatDay,
  formatTime,
  weekdayOf,
  type DayKey,
} from '../lib/day-engine'
import { useEventCache, useTasks } from '../hooks'
import { deleteTask, isTaskDone, occursOn, toggleTask } from '../db/mutations'
import { Tick } from './Tick'

const WINDOW = 14 // day sections ahead
const PAST_WINDOW = 14 // how far back past-due items stay visible

interface Row {
  key: string
  kind: 'event' | 'deadline' | 'task'
  event?: CalEvent
  task?: Task
  occurrence?: DayKey
}

function eventDay(e: CalEvent): DayKey {
  return e.allDay ? (e.date ?? eventDayKey(e.start)) : eventDayKey(e.start)
}

function TaskRow({ task, day, pastLabel }: { task: Task; day?: DayKey; pastLabel?: string }) {
  const done = isTaskDone(task, day)
  return (
    <div className={`row up-row ${done ? 'is-done' : ''}`}>
      <Tick size={26} done={done} onToggle={() => void toggleTask(task.id, day)} label={task.title} />
      <span className="row-text">
        {task.title}
        {task.dueTime && <span className="row-sub num">{task.dueTime}</span>}
        {task.repeatWeekly !== undefined && <span className="row-sub">weekly</span>}
        {pastLabel && <span className="row-sub">{pastLabel}</span>}
      </span>
      <button className="row-x" aria-label={`Delete ${task.title}`} onClick={() => void deleteTask(task.id)}>
        ×
      </button>
    </div>
  )
}

export function Upcoming({ day }: { day: DayKey }) {
  const tasks = useTasks() ?? []
  const cache = useEventCache()
  const events = cache?.events ?? []

  // Past-due, unticked, recent — shown quietly, still tickable.
  const pastDue = tasks
    .filter(
      (t) =>
        t.repeatWeekly === undefined &&
        !t.done &&
        t.dueDate &&
        t.dueDate < day &&
        daysBetween(t.dueDate, day) <= PAST_WINDOW,
    )
    .sort((a, b) => (a.dueDate! < b.dueDate! ? -1 : 1))

  // Next WINDOW days as sections.
  const sections = Array.from({ length: WINDOW }, (_, i) => addDays(day, i)).map((d) => {
    const wd = weekdayOf(d)
    const dayEvents = events
      .filter((e) => eventDay(e) === d)
      .sort((a, b) =>
        a.kind === b.kind ? a.start.localeCompare(b.start) : a.kind === 'deadline' ? -1 : 1,
      )
    const dayTasks = tasks.filter((t) => occursOn(t, d, wd))
    const rows: Row[] = [
      ...dayEvents.map((e) => ({ key: e.id, kind: e.kind, event: e }) as Row),
      ...dayTasks.map((t) => ({ key: t.id, kind: 'task', task: t, occurrence: d }) as Row),
    ]
    return { day: d, rows }
  })

  const horizon = addDays(day, WINDOW - 1)

  // Beyond the window: flat "later" list.
  const laterEvents = events
    .filter((e) => eventDay(e) > horizon)
    .sort((a, b) => a.start.localeCompare(b.start))
    .slice(0, 30)
  const laterTasks = tasks
    .filter((t) => t.repeatWeekly === undefined && !t.done && t.dueDate && t.dueDate > horizon)
    .sort((a, b) => (a.dueDate! < b.dueDate! ? -1 : 1))
  const someday = tasks
    .filter((t) => t.repeatWeekly === undefined && !t.dueDate && !t.done)
    .sort((a, b) => a.createdAt - b.createdAt)

  const nothingAhead =
    sections.every((s) => s.rows.length === 0) &&
    laterEvents.length === 0 &&
    laterTasks.length === 0 &&
    someday.length === 0 &&
    pastDue.length === 0

  return (
    <div className="surface upcoming">
      <header className="up-head">
        <h1 className="today-date">Upcoming</h1>
      </header>

      {nothingAhead && (
        <p className="up-empty voice">Nothing on the books. Capture something with +.</p>
      )}

      {pastDue.length > 0 && (
        <section className="up-section">
          <div className="label up-day">earlier</div>
          {pastDue.map((t) => (
            <TaskRow key={t.id} task={t} pastLabel={`was due ${formatDay(t.dueDate!, 'short')}`} />
          ))}
        </section>
      )}

      {sections.map(({ day: d, rows }) => {
        if (rows.length === 0) return null
        const rel = daysBetween(day, d)
        const heading =
          rel === 0 ? 'Today' : rel === 1 ? 'Tomorrow' : formatDay(d, 'short')
        return (
          <section className="up-section" key={d}>
            <div className="label up-day">{heading}</div>
            {rows.map((r) =>
              r.kind === 'task' ? (
                <TaskRow key={r.key} task={r.task!} day={r.occurrence} />
              ) : (
                <div key={r.key} className={`row up-row up-${r.kind}`}>
                  {r.kind === 'deadline' ? (
                    <span className="label sched-due">due</span>
                  ) : (
                    <span className="num sched-time">
                      {r.event!.allDay ? '—' : formatTime(r.event!.start)}
                    </span>
                  )}
                  <span className="row-text">
                    {r.event!.title}
                    {r.event!.subtitle && <span className="row-sub">{r.event!.subtitle}</span>}
                  </span>
                </div>
              ),
            )}
          </section>
        )
      })}

      {(laterEvents.length > 0 || laterTasks.length > 0) && (
        <section className="up-section">
          <div className="label up-day">later</div>
          {laterTasks.map((t) => (
            <Fragment key={t.id}>
              <div className="row up-row up-later">
                <span className="num sched-time">{formatDay(t.dueDate!, 'short')}</span>
                <span className="row-text">{t.title}</span>
                <button
                  className="row-x"
                  aria-label={`Delete ${t.title}`}
                  onClick={() => void deleteTask(t.id)}
                >
                  ×
                </button>
              </div>
            </Fragment>
          ))}
          {laterEvents.map((e) => (
            <div key={e.id} className="row up-row up-later">
              <span className="num sched-time">{formatDay(eventDay(e), 'short')}</span>
              <span className="row-text">
                {e.title}
                {e.kind === 'deadline' && <span className="row-sub">due</span>}
              </span>
            </div>
          ))}
        </section>
      )}

      {someday.length > 0 && (
        <section className="up-section">
          <div className="label up-day">someday</div>
          {someday.map((t) => (
            <TaskRow key={t.id} task={t} />
          ))}
        </section>
      )}
    </div>
  )
}
