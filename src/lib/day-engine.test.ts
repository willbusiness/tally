import { describe, expect, it } from 'vitest'
import {
  addDays,
  appDayOf,
  daysBetween,
  dayHash,
  eventDayKey,
  formatDay,
  isEveningOf,
  mondayOf,
  seasonWeekOf,
  weekdayOf,
  type Season,
} from './day-engine'

const TZ = 'Australia/Sydney'

// Sydney is UTC+10 (AEST) in winter, UTC+11 (AEDT) in summer.
// DST starts first Sunday of October, ends first Sunday of April.

describe('appDayOf — the 3am boundary', () => {
  it('a normal afternoon is its own day', () => {
    // 2026-07-08 14:00 AEST = 04:00Z
    expect(appDayOf(new Date('2026-07-08T04:00:00Z'), TZ)).toBe('2026-07-08')
  })

  it('opening the app at 1am is still yesterday', () => {
    // 2026-07-08 01:00 AEST = 2026-07-07 15:00Z
    expect(appDayOf(new Date('2026-07-07T15:00:00Z'), TZ)).toBe('2026-07-07')
  })

  it('ticking the last condition at 12:30am wins yesterday, not today', () => {
    // 2026-07-08 00:30 AEST
    expect(appDayOf(new Date('2026-07-07T14:30:00Z'), TZ)).toBe('2026-07-07')
  })

  it('2:59:59am is still yesterday; 3:00:00am is today', () => {
    // 2026-07-08 02:59:59 AEST = 2026-07-07T16:59:59Z
    expect(appDayOf(new Date('2026-07-07T16:59:59Z'), TZ)).toBe('2026-07-07')
    // 2026-07-08 03:00:00 AEST = 2026-07-07T17:00:00Z
    expect(appDayOf(new Date('2026-07-07T17:00:00Z'), TZ)).toBe('2026-07-08')
  })

  it('boundary works across a month edge', () => {
    // 2026-08-01 01:00 AEST → app-day 31 July
    expect(appDayOf(new Date('2026-07-31T15:00:00Z'), TZ)).toBe('2026-07-31')
  })

  it('boundary works across a year edge', () => {
    // 2027-01-01 02:00 AEDT (UTC+11) = 2026-12-31T15:00Z → app-day 31 Dec 2026
    expect(appDayOf(new Date('2026-12-31T15:00:00Z'), TZ)).toBe('2026-12-31')
  })

  it('DST start (2026-10-04, 2am→3am): late night before the jump is still Saturday', () => {
    // 01:30 AEST Sunday 4 Oct = 2026-10-03T15:30Z (offset +10 before the jump)
    expect(appDayOf(new Date('2026-10-03T15:30:00Z'), TZ)).toBe('2026-10-03')
    // First instant after the jump is 3:00am AEDT = 2026-10-03T16:00Z → Sunday begins
    expect(appDayOf(new Date('2026-10-03T16:00:00Z'), TZ)).toBe('2026-10-04')
    // Sunday 09:00 AEDT = 2026-10-03T22:00Z
    expect(appDayOf(new Date('2026-10-03T22:00:00Z'), TZ)).toBe('2026-10-04')
  })

  it('DST end (2026-04-05, 3am→2am): both occurrences of 2:30am belong to Saturday', () => {
    // First 2:30am (AEDT, +11) = 2026-04-04T15:30Z
    expect(appDayOf(new Date('2026-04-04T15:30:00Z'), TZ)).toBe('2026-04-04')
    // Second 2:30am (AEST, +10) = 2026-04-04T16:30Z
    expect(appDayOf(new Date('2026-04-04T16:30:00Z'), TZ)).toBe('2026-04-04')
    // 3:00am AEST = 2026-04-04T17:00Z → Sunday begins
    expect(appDayOf(new Date('2026-04-04T17:00:00Z'), TZ)).toBe('2026-04-05')
  })
})

describe('calendar arithmetic', () => {
  it('addDays crosses months and years', () => {
    expect(addDays('2026-01-31', 1)).toBe('2026-02-01')
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01')
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28')
    expect(addDays('2024-03-01', -1)).toBe('2024-02-29') // leap year
  })

  it('daysBetween is signed', () => {
    expect(daysBetween('2026-07-01', '2026-07-08')).toBe(7)
    expect(daysBetween('2026-07-08', '2026-07-01')).toBe(-7)
  })

  it('weekdayOf uses Monday=0', () => {
    expect(weekdayOf('2026-07-06')).toBe(0) // Monday
    expect(weekdayOf('2026-07-12')).toBe(6) // Sunday
  })

  it('mondayOf finds the week start', () => {
    expect(mondayOf('2026-07-08')).toBe('2026-07-06')
    expect(mondayOf('2026-07-06')).toBe('2026-07-06')
  })
})

describe('eventDayKey', () => {
  it('a 1am gig belongs to the night before', () => {
    // Event at 2026-07-08T01:00 AEST
    expect(eventDayKey('2026-07-07T15:00:00Z', TZ)).toBe('2026-07-07')
  })
  it('a 9am lecture belongs to its own day', () => {
    expect(eventDayKey('2026-07-07T23:00:00Z', TZ)).toBe('2026-07-08')
  })
})

describe('seasonWeekOf', () => {
  // A 13-teaching-week season with a one-week break, in the shape of a
  // university semester: starts Mon 3 Aug 2026, break Mon 28 Sep – Sun 4 Oct.
  const season: Season = {
    name: 'Semester 2',
    start: '2026-08-03',
    end: '2026-11-08',
    breaks: [{ start: '2026-09-28', end: '2026-10-04' }],
  }

  it('week 1 starts at the season start', () => {
    expect(seasonWeekOf('2026-08-03', season)).toEqual({ week: 1, total: 13, isBreak: false })
    expect(seasonWeekOf('2026-08-09', season)).toEqual({ week: 1, total: 13, isBreak: false })
  })

  it('the break week has no number and does not count', () => {
    expect(seasonWeekOf('2026-09-30', season)).toEqual({
      week: undefined,
      total: 13,
      isBreak: true,
    })
  })

  it('numbering resumes after the break', () => {
    // Week before the break is week 8; week after resumes at 9.
    expect(seasonWeekOf('2026-09-25', season)?.week).toBe(8)
    expect(seasonWeekOf('2026-10-05', season)?.week).toBe(9)
  })

  it('the final week is week 13 of 13', () => {
    expect(seasonWeekOf('2026-11-08', season)).toEqual({ week: 13, total: 13, isBreak: false })
  })

  it('outside the season returns null', () => {
    expect(seasonWeekOf('2026-08-02', season)).toBeNull()
    expect(seasonWeekOf('2026-11-09', season)).toBeNull()
  })
})

describe('display + misc', () => {
  it('formats a day for the header', () => {
    expect(formatDay('2026-07-08', 'full')).toBe('Wednesday 8 July')
    expect(formatDay('2026-07-08', 'short')).toMatch(/Wed.*8.*Jul/)
  })

  it('isEveningOf gates the set-tomorrow affordance', () => {
    // 22:00 AEST 2026-07-08 = 12:00Z — evening of the 8th
    expect(isEveningOf('2026-07-08', new Date('2026-07-08T12:00:00Z'), TZ)).toBe(true)
    // 14:00 AEST is not evening
    expect(isEveningOf('2026-07-08', new Date('2026-07-08T04:00:00Z'), TZ)).toBe(false)
    // 1:00am on the 9th is still evening-of-the-8th (pre-3am)
    expect(isEveningOf('2026-07-08', new Date('2026-07-08T15:00:00Z'), TZ)).toBe(true)
  })

  it('dayHash is deterministic and salt-sensitive', () => {
    expect(dayHash('2026-07-08')).toBe(dayHash('2026-07-08'))
    expect(dayHash('2026-07-08')).not.toBe(dayHash('2026-07-08', 1))
  })
})
