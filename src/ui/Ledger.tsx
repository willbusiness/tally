/**
 * The Ledger — the passive counting surface. A contribution-style heatmap
 * that only ever accumulates, and the lifetime days-won number that only
 * ever goes up. Blank days are visually identical to days that haven't
 * happened yet: neutral, never a gap to feel bad about.
 */
import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../db/db'
import {
  addDays,
  formatDay,
  mondayOf,
  parseKey,
  seasonWeekOf,
  type DayKey,
} from '../lib/day-engine'
import { useLifetimeWins, useSettings } from '../hooks'
import { Odometer } from './Odometer'
import type { DayRecord } from '../db/types'

function heatFor(rec: DayRecord | undefined): string {
  if (!rec) return 'var(--heat-blank)'
  if (rec.won) return 'var(--heat-won)'
  const total = rec.conditions.length + (rec.challenge ? 1 : 0)
  const done = rec.conditions.filter((c) => c.done).length + (rec.challenge?.done ? 1 : 0)
  if (total === 0 || done === 0) return 'var(--heat-blank)'
  const f = done / total
  if (f >= 0.75) return 'var(--heat-3)'
  if (f >= 0.5) return 'var(--heat-2)'
  return 'var(--heat-1)'
}

export function Ledger({ day, onBack }: { day: DayKey; onBack: () => void }) {
  const wins = useLifetimeWins()
  const settings = useSettings()
  const records = useLiveQuery(() => db.days.toArray(), [])

  if (records === undefined || settings === undefined) return <div className="surface" />

  const byDay = new Map(records.map((r) => [r.day, r]))
  const season = settings.season
  const inSeason = season && day >= season.start && day <= season.end

  // Range: the season when we're inside one, otherwise the last 12 weeks.
  const start = inSeason ? mondayOf(season.start) : addDays(mondayOf(day), -77)
  const end = inSeason ? mondayOf(season.end) : mondayOf(day)

  const weeks: DayKey[] = []
  for (let m = start; m <= end; m = addDays(m, 7)) weeks.push(m)

  const caption = inSeason
    ? (() => {
        const w = seasonWeekOf(day, season)
        return w?.isBreak
          ? `${season.name} · break`
          : w?.week
            ? `${season.name} · week ${w.week} of ${w.total}`
            : season.name
      })()
    : 'last 12 weeks'

  return (
    <div className="surface ledger">
      <header className="up-head ledger-head">
        <button className="label head-back" onClick={onBack}>
          ‹ today
        </button>
        <h1 className="today-date">The Ledger</h1>
        <div className="ledger-total">
          <Odometer value={wins ?? 0} minDigits={2} />
          <span className="label">days won</span>
        </div>
        <span className="label ledger-caption">{caption}</span>
      </header>

      <div className="heatmap" role="img" aria-label={`Heatmap of days won, ${caption}`}>
        <div className="heat-legend label" aria-hidden="true">
          <span>M</span>
          <span>T</span>
          <span>W</span>
          <span>T</span>
          <span>F</span>
          <span>S</span>
          <span>S</span>
        </div>
        {weeks.map((monday, i) => {
          const w = season ? seasonWeekOf(monday, season) : null
          const monthStart =
            i === 0 || parseKey(monday).month !== parseKey(weeks[i - 1]).month
          const gutter = season
            ? w?.isBreak
              ? '·'
              : w?.week
                ? `w${w.week}`
                : ''
            : monthStart
              ? formatDay(monday, 'month').slice(0, 3).toLowerCase()
              : ''
          return (
            <div className="heat-week" key={monday}>
              <span className="label heat-gutter">{gutter}</span>
              {Array.from({ length: 7 }, (_, d) => addDays(monday, d)).map((k) => {
                const rec = byDay.get(k)
                const isToday = k === day
                return (
                  <span
                    key={k}
                    className={`heat-cell ${isToday ? 'is-today' : ''} ${rec?.won ? 'is-won' : ''}`}
                    style={{ background: heatFor(rec) }}
                    title={formatDay(k, 'short')}
                  />
                )
              })}
            </div>
          )
        })}
      </div>

      <p className="label ledger-note">wins accumulate. nothing ever subtracts.</p>
    </div>
  )
}
