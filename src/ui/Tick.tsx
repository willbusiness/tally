/**
 * The tick — the one interaction repeated every day forever.
 *
 * A machined detent switch: press compresses it, release springs back with
 * overshoot while the four index marks snap 90° (the detent click), the
 * check stroke draws itself, and a single glow pulse settles. Un-ticking is
 * deliberately understated: everything simply returns, no drama.
 */
import { useRef, useState } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { hapticTick } from '../lib/haptics'

interface TickProps {
  done: boolean
  onToggle: () => void
  size?: number
  label?: string
}

export function Tick({ done, onToggle, size = 30, label }: TickProps) {
  const reduced = useReducedMotion()
  // Cumulative rotation so every tick advances the detent — mechanical memory.
  const turns = useRef(0)
  const [pulseKey, setPulseKey] = useState(0)

  const handle = () => {
    hapticTick()
    if (!done) {
      turns.current += 90
      setPulseKey((k) => k + 1)
    }
    onToggle()
  }

  return (
    <motion.button
      type="button"
      className={`tick ${done ? 'is-done' : ''}`}
      role="checkbox"
      aria-checked={done}
      aria-label={label}
      onClick={handle}
      whileTap={reduced ? undefined : { scale: 0.86 }}
      transition={{ type: 'spring', stiffness: 600, damping: 20 }}
      style={{ width: size, height: size }}
    >
      <svg viewBox="0 0 32 32" width={size} height={size} aria-hidden="true">
        {/* glow pulse — one shot on tick */}
        <AnimatePresence>
          {done && pulseKey > 0 && !reduced && (
            <motion.circle
              key={pulseKey}
              cx="16"
              cy="16"
              r="13"
              fill="none"
              stroke="var(--accent)"
              strokeWidth="1.5"
              initial={{ scale: 0.85, opacity: 0.7 }}
              animate={{ scale: 1.45, opacity: 0 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.5, ease: 'easeOut' }}
              style={{ transformOrigin: '16px 16px' }}
            />
          )}
        </AnimatePresence>

        {/* dial ring */}
        <motion.circle
          cx="16"
          cy="16"
          r="12.5"
          fill={done ? 'var(--accent-soft)' : 'transparent'}
          stroke={done ? 'var(--accent)' : 'var(--line-strong)'}
          strokeWidth="1.5"
          animate={{ scale: done ? [1, 1.12, 1] : 1 }}
          transition={{ duration: reduced ? 0 : 0.35, times: [0, 0.4, 1], ease: 'easeOut' }}
          style={{ transformOrigin: '16px 16px' }}
        />

        {/* detent index marks — snap 90° per tick */}
        <motion.g
          stroke={done ? 'var(--accent)' : 'var(--ink-faint)'}
          strokeWidth="1.5"
          strokeLinecap="round"
          animate={{ rotate: reduced ? 0 : turns.current }}
          transition={{ type: 'spring', stiffness: 260, damping: 17 }}
          style={{ transformOrigin: '16px 16px' }}
          opacity={done ? 1 : 0.9}
        >
          <line x1="16" y1="1" x2="16" y2="4.5" />
          <line x1="16" y1="27.5" x2="16" y2="31" />
          <line x1="1" y1="16" x2="4.5" y2="16" />
          <line x1="27.5" y1="16" x2="31" y2="16" />
        </motion.g>

        {/* the check draws itself */}
        <motion.path
          d="M10.2 16.6 L14.3 20.6 L21.8 11.6"
          fill="none"
          stroke="var(--accent)"
          strokeWidth="2.4"
          strokeLinecap="round"
          strokeLinejoin="round"
          initial={false}
          animate={{ pathLength: done ? 1 : 0, opacity: done ? 1 : 0 }}
          transition={
            reduced
              ? { duration: 0 }
              : done
                ? { pathLength: { duration: 0.2, ease: [0.2, 0.8, 0.2, 1], delay: 0.04 } }
                : { duration: 0.12 }
          }
        />
      </svg>
    </motion.button>
  )
}
