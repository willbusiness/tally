/**
 * Capture — the global plus. Title, optional date/time, optional weekly
 * repeat, save. If this isn't faster than Apple Notes, it has failed.
 */
import { useEffect, useRef, useState } from 'react'
import { addDays, formatDay, weekdayOf, type DayKey } from '../lib/day-engine'
import { addTask } from '../db/mutations'
import { hapticTick } from '../lib/haptics'
import { Sheet } from './Sheet'

const WEEKDAY_NAMES = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']

const TIMES: string[] = []
for (let h = 6; h < 24; h++) TIMES.push(`${h}:00`, `${h}:30`)

interface Props {
  open: boolean
  day: DayKey
  onClose: () => void
}

export function CaptureSheet({ open, day, onClose }: Props) {
  const [title, setTitle] = useState('')
  const [date, setDate] = useState<DayKey | undefined>()
  const [time, setTime] = useState<string | undefined>()
  const [repeat, setRepeat] = useState(false)
  const inputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (open) {
      setTitle('')
      setDate(undefined)
      setTime(undefined)
      setRepeat(false)
      // focus after the sheet spring starts so iOS brings the keyboard up
      const t = setTimeout(() => inputRef.current?.focus(), 80)
      return () => clearTimeout(t)
    }
  }, [open])

  const save = () => {
    if (!title.trim()) return
    hapticTick()
    void addTask({
      title,
      dueDate: date,
      dueTime: time,
      repeatWeekly: repeat && date ? weekdayOf(date) : undefined,
    })
    onClose()
  }

  const dateChips: { key: DayKey | undefined; text: string }[] = [
    { key: undefined, text: 'No date' },
    { key: day, text: 'Today' },
    { key: addDays(day, 1), text: 'Tomorrow' },
    ...Array.from({ length: 12 }, (_, i) => {
      const d = addDays(day, i + 2)
      return { key: d, text: formatDay(d, 'short') }
    }),
  ]

  return (
    <Sheet open={open} onClose={onClose} label="Capture">
      <input
        ref={inputRef}
        className="cap-title"
        value={title}
        placeholder="What landed?"
        maxLength={120}
        enterKeyHint="done"
        onChange={(e) => setTitle(e.target.value)}
        onKeyDown={(e) => e.key === 'Enter' && save()}
      />

      <div className="chip-row" role="listbox" aria-label="Date">
        {dateChips.map((c) => (
          <button
            key={c.text}
            className={`chip ${date === c.key ? 'is-on' : ''}`}
            onClick={() => {
              setDate(c.key)
              if (!c.key) {
                setTime(undefined)
                setRepeat(false)
              }
            }}
          >
            {c.text}
          </button>
        ))}
      </div>

      {date && (
        <div className="chip-row" role="listbox" aria-label="Time">
          <button className={`chip ${!time ? 'is-on' : ''}`} onClick={() => setTime(undefined)}>
            Anytime
          </button>
          {TIMES.map((t) => (
            <button
              key={t}
              className={`chip num ${time === t ? 'is-on' : ''}`}
              onClick={() => setTime(t)}
            >
              {t}
            </button>
          ))}
        </div>
      )}

      {date && (
        <div className="chip-row">
          <button className={`chip ${repeat ? 'is-on' : ''}`} onClick={() => setRepeat(!repeat)}>
            Every {WEEKDAY_NAMES[weekdayOf(date)]}
          </button>
        </div>
      )}

      <button className="cap-save" disabled={!title.trim()} onClick={save}>
        Save
      </button>
    </Sheet>
  )
}
