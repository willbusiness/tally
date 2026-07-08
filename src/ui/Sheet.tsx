/** Bottom sheet — the app's only modal surface. */
import { type ReactNode, useEffect } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'

interface SheetProps {
  open: boolean
  onClose: () => void
  label?: string
  children: ReactNode
  tall?: boolean
}

export function Sheet({ open, onClose, label, children, tall }: SheetProps) {
  const reduced = useReducedMotion()

  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, onClose])

  return (
    <AnimatePresence>
      {open && (
        <>
          <motion.div
            className="sheet-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
            onClick={onClose}
          />
          <motion.div
            className={`sheet ${tall ? 'sheet-tall' : ''}`}
            role="dialog"
            aria-label={label}
            initial={reduced ? { opacity: 0 } : { y: '105%' }}
            animate={reduced ? { opacity: 1 } : { y: 0 }}
            exit={reduced ? { opacity: 0 } : { y: '105%' }}
            transition={{ type: 'spring', stiffness: 380, damping: 36 }}
          >
            <div className="sheet-grab" aria-hidden="true" />
            {label && <div className="label sheet-label">{label}</div>}
            {children}
          </motion.div>
        </>
      )}
    </AnimatePresence>
  )
}
