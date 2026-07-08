/**
 * The loadout — 2–4 win conditions declared in the morning. Inline add,
 * enter-to-add, hard cap of 4. Conditions vanish with the day by design:
 * they live only inside the day record.
 */
import { useRef, useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import type { DayRecord } from '../db/types'
import type { DayKey } from '../lib/day-engine'
import {
  addCondition,
  MAX_CONDITIONS,
  removeCondition,
  toggleCondition,
} from '../db/mutations'
import { Tick } from './Tick'

interface LoadoutProps {
  day: DayKey
  record: DayRecord | null
  /** Edit mode (used for "set tomorrow"): no ticking, just composing. */
  composeOnly?: boolean
}

export function Loadout({ day, record, composeOnly }: LoadoutProps) {
  const [draft, setDraft] = useState('')
  const inputRef = useRef<HTMLInputElement>(null)
  const conditions = record?.conditions ?? []
  const canAdd = conditions.length < MAX_CONDITIONS

  const submit = () => {
    const text = draft.trim()
    if (!text) return
    void addCondition(day, text)
    setDraft('')
    // keep the keyboard up for the next one — morning flow is a chain
    inputRef.current?.focus()
  }

  return (
    <div className="loadout">
      <AnimatePresence initial={false}>
        {conditions.map((c) => (
          <motion.div
            key={c.id}
            className={`row cond-row ${c.done ? 'is-done' : ''}`}
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, height: 0, marginTop: 0 }}
            transition={{ duration: 0.18, ease: 'easeOut' }}
          >
            {composeOnly ? (
              <span className="cond-slot-dot" aria-hidden="true" />
            ) : (
              <Tick done={c.done} onToggle={() => void toggleCondition(day, c.id)} label={c.text} />
            )}
            <span className="row-text">{c.text}</span>
            {(composeOnly || !c.done) && (
              <button
                className="row-x"
                aria-label={`Remove ${c.text}`}
                onClick={() => void removeCondition(day, c.id)}
              >
                ×
              </button>
            )}
          </motion.div>
        ))}
      </AnimatePresence>

      {canAdd && (
        <div className="row cond-add">
          <span className="cond-slot-dot" aria-hidden="true" />
          <input
            ref={inputRef}
            className="cond-input"
            value={draft}
            enterKeyHint="done"
            placeholder={
              conditions.length === 0 ? 'What makes today a win?' : 'Anything else?'
            }
            maxLength={80}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && submit()}
            onBlur={() => draft.trim() && submit()}
          />
        </div>
      )}
    </div>
  )
}
