/**
 * Lifetime-wins counter. Digits roll like a mechanical odometer — the number
 * only ever goes up, and it should feel like it.
 */
import { motion, useReducedMotion } from 'motion/react'

const DIGITS = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9]

function DigitWheel({ digit }: { digit: number }) {
  const reduced = useReducedMotion()
  return (
    <span className="odo-digit" aria-hidden="true">
      <motion.span
        className="odo-strip"
        animate={{ y: `${-digit}em` }}
        transition={
          reduced ? { duration: 0 } : { type: 'spring', stiffness: 120, damping: 16, mass: 0.6 }
        }
      >
        {DIGITS.map((d) => (
          <span key={d}>{d}</span>
        ))}
      </motion.span>
    </span>
  )
}

export function Odometer({ value, minDigits = 1 }: { value: number; minDigits?: number }) {
  const str = String(Math.max(0, value)).padStart(minDigits, '0')
  return (
    <span className="odometer num" role="text" aria-label={String(value)}>
      {str.split('').map((ch, i) => (
        <DigitWheel key={str.length - i} digit={Number(ch)} />
      ))}
    </span>
  )
}
