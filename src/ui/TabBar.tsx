/** Bottom bar: two surfaces and the global plus. Nothing else. */
import { hapticTick } from '../lib/haptics'

interface Props {
  surface: 'today' | 'upcoming' | 'ledger'
  onToday: () => void
  onUpcoming: () => void
  onCapture: () => void
}

export function TabBar({ surface, onToday, onUpcoming, onCapture }: Props) {
  return (
    <nav className="tabbar" aria-label="Main">
      <button
        className={`tab label ${surface === 'today' || surface === 'ledger' ? 'is-on' : ''}`}
        onClick={onToday}
      >
        Today
      </button>
      <button
        className="tab-plus"
        aria-label="Capture"
        onClick={() => {
          hapticTick()
          onCapture()
        }}
      >
        <svg viewBox="0 0 20 20" width="20" height="20" aria-hidden="true">
          <path
            d="M10 3v14M3 10h14"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
          />
        </svg>
      </button>
      <button
        className={`tab label ${surface === 'upcoming' ? 'is-on' : ''}`}
        onClick={onUpcoming}
      >
        Upcoming
      </button>
    </nav>
  )
}
