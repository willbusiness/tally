import { describe, expect, it } from 'vitest'
import {
  cleanTitle,
  isDeadline,
  normalizeEvents,
  type RawEvent,
} from '../../supabase/functions/ics/normalize.ts'

function raw(over: Partial<RawEvent>): RawEvent {
  return {
    uid: 'u1',
    summary: 'Thing',
    start: '2026-08-05T23:00:00.000Z',
    allDay: false,
    feedId: 'f1',
    feedLabel: 'uni',
    ...over,
  }
}

describe('cleanTitle — noisy feed titles become readable', () => {
  it('splits USyd-style course code + session', () => {
    expect(cleanTitle('MTRX1702 Mechatronics 1 Lecture 01')).toEqual({
      title: 'Mechatronics 1',
      subtitle: 'Lecture · MTRX1702',
    })
  })

  it('handles code with delivery suffix and no session', () => {
    expect(cleanTitle('AMME1362_S2C_ND Materials 1')).toEqual({
      title: 'Materials 1',
      subtitle: 'AMME1362',
    })
  })

  it('keeps the session word as title when nothing else remains', () => {
    expect(cleanTitle('MTRX1702 Tutorial 02').title).toBe('Tutorial')
  })

  it('moves Canvas bracket noise to the subtitle', () => {
    expect(cleanTitle('Design report draft [MTRX1702]')).toEqual({
      title: 'Design report draft',
      subtitle: 'MTRX1702',
    })
  })

  it('decodes entities and collapses whitespace', () => {
    expect(cleanTitle('Fish &amp; chips night   at work').title).toBe(
      'Fish & chips night at work',
    )
  })

  it('never returns an empty title', () => {
    expect(cleanTitle('').title).toBe('Untitled')
  })
})

describe('isDeadline', () => {
  it('canvas feeds are deadlines', () => {
    expect(isDeadline(raw({ feedLabel: 'canvas' }))).toBe(true)
  })
  it('assignment uids are deadlines', () => {
    expect(isDeadline(raw({ uid: 'event-assignment-1234' }))).toBe(true)
  })
  it('a lecture is not', () => {
    expect(isDeadline(raw({ summary: 'MTRX1702 Lecture' }))).toBe(false)
  })
})

describe('normalizeEvents', () => {
  it('dedupes the same thing across feeds', () => {
    const events = normalizeEvents([
      raw({ feedId: 'a', summary: 'Football' }),
      raw({ feedId: 'b', uid: 'u2', summary: 'Football' }),
    ])
    expect(events).toHaveLength(1)
  })

  it('keeps different times of the same title', () => {
    const events = normalizeEvents([
      raw({ summary: 'Shift' }),
      raw({ uid: 'u2', summary: 'Shift', start: '2026-08-06T23:00:00.000Z' }),
    ])
    expect(events).toHaveLength(2)
  })

  it('sorts by start', () => {
    const events = normalizeEvents([
      raw({ summary: 'B', start: '2026-08-07T00:00:00.000Z' }),
      raw({ uid: 'u2', summary: 'A', start: '2026-08-05T00:00:00.000Z' }),
    ])
    expect(events.map((e) => e.title)).toEqual(['A', 'B'])
  })
})
