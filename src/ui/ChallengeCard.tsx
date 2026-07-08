/**
 * The daily challenge — one of the two permitted moments of theatre.
 * Face-down machined plate; a tap flips it. One re-roll, which spins the
 * plate once and commits. An unrevealed challenge never joins the day.
 */
import { motion, useReducedMotion } from 'motion/react'
import type { DayRecord } from '../db/types'
import type { DayKey } from '../lib/day-engine'
import { rerollChallenge, revealChallenge, toggleChallenge } from '../db/mutations'
import { hapticTick } from '../lib/haptics'
import { Tick } from './Tick'

interface Props {
  day: DayKey
  record: DayRecord | null
  bankEmpty: boolean
}

export function ChallengeCard({ day, record, bankEmpty }: Props) {
  const reduced = useReducedMotion()
  const challenge = record?.challenge

  if (bankEmpty && !challenge) {
    return (
      <div className="chal chal-empty">
        <span className="label">Daily challenge</span>
        <p className="chal-empty-text">The bank’s empty. Stock it in settings.</p>
      </div>
    )
  }

  if (!challenge) {
    return (
      <motion.button
        className="chal chal-facedown"
        onClick={() => {
          hapticTick()
          void revealChallenge(day)
        }}
        whileTap={reduced ? undefined : { scale: 0.97 }}
        aria-label="Reveal today's challenge"
      >
        <span className="chal-hatch" aria-hidden="true" />
        <span className="label chal-facedown-label">Daily challenge</span>
        <span className="chal-tap">Tap to turn it over</span>
      </motion.button>
    )
  }

  return (
    <motion.div
      className={`chal chal-revealed ${challenge.done ? 'is-done' : ''}`}
      key={challenge.challengeId}
      initial={reduced ? { opacity: 0 } : { rotateX: -88, opacity: 0 }}
      animate={{ rotateX: 0, opacity: 1 }}
      transition={{ type: 'spring', stiffness: 220, damping: 20 }}
      style={{ transformPerspective: 700, transformOrigin: 'top center' }}
    >
      <div className="chal-head">
        <span className="label">Daily challenge</span>
        {!challenge.done && !challenge.rerollUsed && (
          <button
            className="chal-reroll label"
            onClick={() => {
              hapticTick()
              void rerollChallenge(day)
            }}
          >
            ↻ re-roll
          </button>
        )}
        {challenge.rerollUsed && !challenge.done && (
          <span className="label chal-reroll-spent">re-rolled</span>
        )}
      </div>
      <div className="row chal-row">
        <Tick
          done={challenge.done}
          onToggle={() => void toggleChallenge(day)}
          label={challenge.text}
        />
        <span className="row-text">{challenge.text}</span>
      </div>
    </motion.div>
  )
}
