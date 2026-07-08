/**
 * Adjust — everything off the daily path: calendar feeds, the challenge
 * bank, season framing, backup, export/import, theme. Dense is fine here;
 * the daily surfaces stay clean because this exists.
 */
import { useRef, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../db/db'
import type { Season } from '../lib/day-engine'
import { addFeed, deleteFeed, updateSettings } from '../db/mutations'
import { useSettings } from '../hooks'
import { applySnapshot, downloadExport, isSnapshot } from '../logic/snapshot'
import { refreshEvents } from '../logic/events'
import { BankEditor } from './BankEditor'
import { BackupSection } from './BackupSection'
import { Sheet } from './Sheet'

type Pane = 'root' | 'bank'

export function SettingsSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [pane, setPane] = useState<Pane>('root')
  const settings = useSettings()
  const feeds = useLiveQuery(() => db.feeds.filter((f) => !f.deletedAt).toArray(), []) ?? []
  const bankCount =
    useLiveQuery(() => db.challenges.filter((c) => !c.deletedAt).count(), []) ?? 0

  const [feedUrl, setFeedUrl] = useState('')
  const [feedLabel, setFeedLabel] = useState('')
  const [importNote, setImportNote] = useState<string | null>(null)
  const fileRef = useRef<HTMLInputElement>(null)

  const season = settings?.season

  const saveFeed = () => {
    if (!feedUrl.trim()) return
    void addFeed(feedUrl, feedLabel || 'calendar').then(() => refreshEvents(true))
    setFeedUrl('')
    setFeedLabel('')
  }

  const patchSeason = (patch: Partial<Season>) => {
    const next: Season = {
      name: season?.name ?? 'Season',
      start: season?.start ?? '',
      end: season?.end ?? '',
      breaks: season?.breaks ?? [],
      ...patch,
    }
    void updateSettings({ season: next })
  }

  const onImportFile = async (file: File) => {
    try {
      const parsed: unknown = JSON.parse(await file.text())
      if (!isSnapshot(parsed)) throw new Error('not a Tally backup')
      await applySnapshot(parsed)
      setImportNote('Restored. Everything merged.')
    } catch {
      setImportNote('That file didn’t look like a Tally backup.')
    }
  }

  const close = () => {
    setPane('root')
    onClose()
  }

  return (
    <Sheet open={open} onClose={close} label={pane === 'bank' ? 'Challenge bank' : 'Adjust'} tall>
      {pane === 'bank' ? (
        <BankEditor onBack={() => setPane('root')} />
      ) : (
        <div className="settings">
          <section className="set-section">
            <div className="label set-head">Calendars</div>
            {feeds.map((f) => (
              <div className="row set-feed" key={f.id}>
                <span className="row-text">
                  {f.label}
                  <span className="row-sub set-url">{f.url}</span>
                </span>
                <button
                  className="row-x"
                  aria-label={`Remove ${f.label}`}
                  onClick={() => void deleteFeed(f.id)}
                >
                  ×
                </button>
              </div>
            ))}
            <div className="set-feed-add">
              <input
                className="set-input"
                placeholder="Paste an ICS URL (uni, Canvas, roster…)"
                value={feedUrl}
                inputMode="url"
                onChange={(e) => setFeedUrl(e.target.value)}
              />
              {feedUrl.trim() && (
                <>
                  <input
                    className="set-input"
                    placeholder="Call it something — uni / work / canvas"
                    value={feedLabel}
                    onChange={(e) => setFeedLabel(e.target.value)}
                    onKeyDown={(e) => e.key === 'Enter' && saveFeed()}
                  />
                  <button className="set-btn" onClick={saveFeed}>
                    Add calendar
                  </button>
                </>
              )}
            </div>
          </section>

          <section className="set-section">
            <div className="label set-head">Challenge bank</div>
            <button className="set-btn" onClick={() => setPane('bank')}>
              {bankCount} challenges · edit the bank
            </button>
          </section>

          <section className="set-section">
            <div className="label set-head">Season</div>
            {season ? (
              <div className="set-season">
                <input
                  className="set-input"
                  value={season.name}
                  placeholder="Name — Semester 2, Preseason…"
                  onChange={(e) => patchSeason({ name: e.target.value })}
                />
                <div className="set-dates">
                  <label className="label">
                    start
                    <input
                      type="date"
                      className="set-input set-date"
                      value={season.start}
                      onChange={(e) => patchSeason({ start: e.target.value })}
                    />
                  </label>
                  <label className="label">
                    end
                    <input
                      type="date"
                      className="set-input set-date"
                      value={season.end}
                      onChange={(e) => patchSeason({ end: e.target.value })}
                    />
                  </label>
                </div>
                <div className="set-dates">
                  <label className="label">
                    break from
                    <input
                      type="date"
                      className="set-input set-date"
                      value={season.breaks[0]?.start ?? ''}
                      onChange={(e) =>
                        patchSeason({
                          breaks: e.target.value
                            ? [{ start: e.target.value, end: season.breaks[0]?.end ?? e.target.value }]
                            : [],
                        })
                      }
                    />
                  </label>
                  <label className="label">
                    to
                    <input
                      type="date"
                      className="set-input set-date"
                      value={season.breaks[0]?.end ?? ''}
                      onChange={(e) =>
                        patchSeason({
                          breaks: season.breaks[0]
                            ? [{ ...season.breaks[0], end: e.target.value }]
                            : [],
                        })
                      }
                    />
                  </label>
                </div>
                <button className="set-btn" onClick={() => void updateSettings({ season: undefined })}>
                  Clear season
                </button>
              </div>
            ) : (
              <button
                className="set-btn"
                onClick={() => patchSeason({ name: 'Semester', breaks: [] })}
              >
                Frame the heatmap by a season
              </button>
            )}
          </section>

          <BackupSection />

          <section className="set-section">
            <div className="label set-head">Your data</div>
            <div className="set-row2">
              <button className="set-btn" onClick={() => void downloadExport()}>
                Export
              </button>
              <button className="set-btn" onClick={() => fileRef.current?.click()}>
                Import
              </button>
            </div>
            <input
              ref={fileRef}
              type="file"
              accept="application/json"
              hidden
              onChange={(e) => {
                const f = e.target.files?.[0]
                if (f) void onImportFile(f)
                e.target.value = ''
              }}
            />
            {importNote && <p className="set-note">{importNote}</p>}
          </section>

          <section className="set-section">
            <div className="label set-head">Theme</div>
            <div className="chip-row">
              {(['system', 'dark', 'light'] as const).map((t) => (
                <button
                  key={t}
                  className={`chip ${settings?.theme === t ? 'is-on' : ''}`}
                  onClick={() => void updateSettings({ theme: t })}
                >
                  {t}
                </button>
              ))}
            </div>
          </section>
        </div>
      )}
    </Sheet>
  )
}
