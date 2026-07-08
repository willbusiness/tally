/**
 * Backup — not an account. One long code, minted once, saved somewhere safe
 * (Notes is fine). After that it's invisible: everything mirrors to the
 * cloud on its own, and the code brings it all back on any phone.
 */
import { useState, useSyncExternalStore } from 'react'
import {
  detachBackup,
  enableBackup,
  getSyncState,
  restoreBackup,
  subscribeSync,
  syncConfigured,
  syncNow,
} from '../logic/sync'

export function BackupSection() {
  const state = useSyncExternalStore(subscribeSync, getSyncState)
  const [freshCode, setFreshCode] = useState<string | null>(null)
  const [showCode, setShowCode] = useState(false)
  const [restoreOpen, setRestoreOpen] = useState(false)
  const [codeInput, setCodeInput] = useState('')
  const [note, setNote] = useState<string | null>(null)
  const [working, setWorking] = useState(false)

  if (!syncConfigured()) {
    return (
      <section className="set-section">
        <div className="label set-head">Backup</div>
        <p className="set-note">Cloud backup isn’t wired up in this build. Export still works.</p>
      </section>
    )
  }

  const copyCode = (code: string) => {
    void navigator.clipboard?.writeText(code)
    setNote('Copied. Paste it into Notes or your password manager — that’s the whole job.')
  }

  if (state.attached && state.code) {
    return (
      <section className="set-section">
        <div className="label set-head">Backup</div>
        {freshCode ? (
          <>
            <p className="set-note">
              Backup’s on. This code is the only way back in on a new phone — save it somewhere
              that isn’t this app:
            </p>
            <button className="set-btn sync-code num" onClick={() => copyCode(freshCode)}>
              {freshCode}
            </button>
            <button className="set-btn" onClick={() => copyCode(freshCode)}>
              Copy code
            </button>
            <button className="set-btn" onClick={() => setFreshCode(null)}>
              Saved it
            </button>
          </>
        ) : (
          <>
            <p className="set-note">
              Mirrored to the cloud
              {state.lastSyncAt
                ? ` — last synced ${new Date(state.lastSyncAt).toLocaleTimeString('en-AU', {
                    hour: 'numeric',
                    minute: '2-digit',
                  })}`
                : ''}
              .
            </p>
            {showCode && (
              <button className="set-btn sync-code num" onClick={() => copyCode(state.code!)}>
                {state.code}
              </button>
            )}
            <div className="set-row2">
              <button className="set-btn" onClick={() => setShowCode(!showCode)}>
                {showCode ? 'Hide code' : 'Show code'}
              </button>
              <button className="set-btn" onClick={() => void syncNow()}>
                {state.syncing ? 'Syncing…' : 'Sync now'}
              </button>
            </div>
            <button className="set-btn set-quiet" onClick={() => void detachBackup()}>
              Turn off backup
            </button>
          </>
        )}
        {note && <p className="set-note">{note}</p>}
      </section>
    )
  }

  return (
    <section className="set-section">
      <div className="label set-head">Backup</div>
      <p className="set-note">
        Mirrors everything to the cloud so a long break — or a new phone — can’t take your
        history. No account; one code you save once.
      </p>
      <div className="set-row2">
        <button
          className="set-btn"
          disabled={working}
          onClick={() => {
            setWorking(true)
            void enableBackup().then((code) => {
              setFreshCode(code)
              setWorking(false)
            })
          }}
        >
          {working ? 'Setting up…' : 'Turn on backup'}
        </button>
        <button className="set-btn" onClick={() => setRestoreOpen(!restoreOpen)}>
          I have a code
        </button>
      </div>
      {restoreOpen && (
        <div className="set-feed-add">
          <input
            className="set-input num"
            placeholder="tally-xxxxx-xxxxx-xxxxx-xxxxx-xxxxx"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            value={codeInput}
            onChange={(e) => setCodeInput(e.target.value)}
          />
          <button
            className="set-btn"
            disabled={working || codeInput.trim().length < 20}
            onClick={() => {
              setWorking(true)
              setNote(null)
              void restoreBackup(codeInput).then((r) => {
                setWorking(false)
                if (r.ok) {
                  setRestoreOpen(false)
                  setNote('Restored. Everything’s back.')
                } else {
                  setNote(r.error ?? 'Something went sideways. Try again.')
                }
              })
            }}
          >
            {working ? 'Restoring…' : 'Restore'}
          </button>
        </div>
      )}
      {note && <p className="set-note">{note}</p>}
    </section>
  )
}
