/**
 * Today's schedule — read-only calendar events merged with captured tasks
 * that land today. Assembled before the user arrives; zero interaction cost.
 */
import type { CalEvent, Task } from '../db/types'
import type { DayKey } from '../lib/day-engine'
import { formatTime } from '../lib/day-engine'
import { isTaskDone, toggleTask } from '../db/mutations'
import { Tick } from './Tick'

interface Props {
  day: DayKey
  events: CalEvent[]
  tasks: Task[]
  hasFeeds: boolean
  onOpenSettings: () => void
}

export function Schedule({ day, events, tasks, hasFeeds, onOpenSettings }: Props) {
  const deadlines = events.filter((e) => e.kind === 'deadline')
  const timed = events.filter((e) => e.kind !== 'deadline')

  if (events.length === 0 && tasks.length === 0) {
    return (
      <div className="sched">
        {hasFeeds ? (
          <p className="sched-empty">Nothing on. Rare.</p>
        ) : (
          <button className="sched-hint" onClick={onOpenSettings}>
            Calendars land here — paste your feeds in settings.
          </button>
        )}
      </div>
    )
  }

  return (
    <div className="sched">
      {deadlines.map((e) => (
        <div key={e.id} className="row sched-row sched-deadline">
          <span className="label sched-due">due</span>
          <span className="row-text">
            {e.title}
            {e.subtitle && <span className="row-sub">{e.subtitle}</span>}
          </span>
        </div>
      ))}
      {timed.map((e) => (
        <div key={e.id} className="row sched-row">
          <span className="num sched-time">{e.allDay ? '—' : formatTime(e.start)}</span>
          <span className="row-text">
            {e.title}
            {e.subtitle && <span className="row-sub">{e.subtitle}</span>}
          </span>
        </div>
      ))}
      {tasks.map((t) => {
        const done = isTaskDone(t, day)
        return (
          <div key={t.id} className={`row sched-row sched-task ${done ? 'is-done' : ''}`}>
            <Tick
              size={26}
              done={done}
              onToggle={() => void toggleTask(t.id, day)}
              label={t.title}
            />
            <span className="row-text">
              {t.title}
              {t.dueTime && <span className="row-sub num">{t.dueTime}</span>}
            </span>
          </div>
        )
      })}
    </div>
  )
}
