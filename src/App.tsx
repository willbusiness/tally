import { useEffect, useState } from 'react'
import { useAppDay, useLifetimeWins, useSettings } from './hooks'
import { configureDayEngine } from './lib/day-engine'
import { refreshEvents } from './logic/events'
import { initSync } from './logic/sync'
import { Today } from './ui/Today'
import { Upcoming } from './ui/Upcoming'
import { Ledger } from './ui/Ledger'
import { TabBar } from './ui/TabBar'
import { CaptureSheet } from './ui/CaptureSheet'
import { SettingsSheet } from './ui/SettingsSheet'

type Surface = 'today' | 'upcoming' | 'ledger'

export default function App() {
  const day = useAppDay()
  const settings = useSettings()
  const wins = useLifetimeWins()
  const [surface, setSurface] = useState<Surface>('today')
  const [captureOpen, setCaptureOpen] = useState(false)
  const [settingsOpen, setSettingsOpen] = useState(false)

  useEffect(() => {
    if (settings?.timezone) configureDayEngine({ timezone: settings.timezone })
    const root = document.documentElement
    if (settings?.theme && settings.theme !== 'system') root.dataset.theme = settings.theme
    else delete root.dataset.theme
  }, [settings])

  useEffect(() => {
    initSync()
    void refreshEvents()
    const onVisible = () => {
      if (document.visibilityState === 'visible') void refreshEvents()
    }
    document.addEventListener('visibilitychange', onVisible)
    return () => document.removeEventListener('visibilitychange', onVisible)
  }, [])

  return (
    <div className="app">
      {surface === 'today' && (
        <Today
          day={day}
          wins={wins ?? 0}
          onOpenLedger={() => setSurface('ledger')}
          onOpenSettings={() => setSettingsOpen(true)}
        />
      )}
      {surface === 'upcoming' && <Upcoming day={day} />}
      {surface === 'ledger' && <Ledger day={day} onBack={() => setSurface('today')} />}

      <TabBar
        surface={surface}
        onToday={() => setSurface('today')}
        onUpcoming={() => setSurface('upcoming')}
        onCapture={() => setCaptureOpen(true)}
      />

      <CaptureSheet open={captureOpen} day={day} onClose={() => setCaptureOpen(false)} />
      <SettingsSheet open={settingsOpen} onClose={() => setSettingsOpen(false)} />
    </div>
  )
}
