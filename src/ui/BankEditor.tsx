/**
 * Challenge bank editor. Built to take a huge, personally curated bank:
 * single add, bulk paste (one per line), rest and retire without deleting.
 */
import { useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../db/db'
import { addChallenges, deleteChallenge, updateChallenge } from '../db/mutations'

export function BankEditor({ onBack }: { onBack: () => void }) {
  const challenges =
    useLiveQuery(
      () => db.challenges.filter((c) => !c.deletedAt).toArray(),
      [],
    )?.sort((a, b) => a.text.localeCompare(b.text)) ?? []

  const [draft, setDraft] = useState('')
  const [bulkOpen, setBulkOpen] = useState(false)
  const [bulk, setBulk] = useState('')

  const add = () => {
    if (!draft.trim()) return
    void addChallenges([draft])
    setDraft('')
  }

  const addBulk = () => {
    const lines = bulk.split('\n')
    void addChallenges(lines)
    setBulk('')
    setBulkOpen(false)
  }

  return (
    <div className="bank">
      <button className="label head-back" onClick={onBack}>
        ‹ adjust
      </button>

      <div className="bank-add">
        <input
          className="set-input"
          placeholder="Add a challenge…"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && add()}
        />
        <button className="set-btn bank-bulk-toggle" onClick={() => setBulkOpen(!bulkOpen)}>
          {bulkOpen ? 'Close bulk add' : 'Bulk add — paste a list'}
        </button>
        {bulkOpen && (
          <>
            <textarea
              className="set-input bank-bulk"
              rows={6}
              placeholder={'One per line:\nRun 5km before 9am\nCold shower, full length'}
              value={bulk}
              onChange={(e) => setBulk(e.target.value)}
            />
            <button className="set-btn" onClick={addBulk} disabled={!bulk.trim()}>
              Add {bulk.split('\n').filter((l) => l.trim()).length || ''} challenges
            </button>
          </>
        )}
      </div>

      {challenges.length === 0 && (
        <p className="set-note">Empty bank. The card stays face down until you stock it.</p>
      )}

      <div className="bank-list">
        {challenges.map((c) => (
          <div key={c.id} className={`row bank-row ${c.active ? '' : 'is-resting'}`}>
            <button
              className={`bank-dot ${c.active ? 'is-on' : ''}`}
              aria-label={c.active ? 'Rest this challenge' : 'Put back in rotation'}
              onClick={() => void updateChallenge(c.id, { active: !c.active })}
            />
            <span className="row-text">{c.text}</span>
            <button
              className="row-x"
              aria-label={`Delete ${c.text}`}
              onClick={() => void deleteChallenge(c.id)}
            >
              ×
            </button>
          </div>
        ))}
      </div>
      {challenges.length > 0 && (
        <p className="label bank-note">tap the dot to rest a challenge without deleting it</p>
      )}
    </div>
  )
}
