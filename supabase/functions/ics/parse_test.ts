import { assertEquals, assert } from 'jsr:@std/assert@1'
import { parseFeed } from './parse.ts'

const FIXTURE = [
  'BEGIN:VCALENDAR',
  'VERSION:2.0',
  'PRODID:-//Test//Test//EN',
  'BEGIN:VTIMEZONE',
  'TZID:Australia/Sydney',
  'BEGIN:STANDARD',
  'DTSTART:19700405T030000',
  'RRULE:FREQ=YEARLY;BYMONTH=4;BYDAY=1SU',
  'TZOFFSETFROM:+1100',
  'TZOFFSETTO:+1000',
  'END:STANDARD',
  'BEGIN:DAYLIGHT',
  'DTSTART:19701004T020000',
  'RRULE:FREQ=YEARLY;BYMONTH=10;BYDAY=1SU',
  'TZOFFSETFROM:+1000',
  'TZOFFSETTO:+1100',
  'END:DAYLIGHT',
  'END:VTIMEZONE',
  'BEGIN:VEVENT',
  'UID:lecture-1',
  'SUMMARY:MTRX1702 Mechatronics 1 Lecture 01',
  'DTSTART;TZID=Australia/Sydney:20260803T090000',
  'DTEND;TZID=Australia/Sydney:20260803T100000',
  'RRULE:FREQ=WEEKLY;COUNT=13',
  'END:VEVENT',
  'BEGIN:VEVENT',
  'UID:event-assignment-99',
  'SUMMARY:Design report draft [MTRX1702]',
  'DTSTART;VALUE=DATE:20260814',
  'END:VEVENT',
  'BEGIN:VEVENT',
  'UID:ancient-1',
  'SUMMARY:Way in the past',
  'DTSTART;TZID=Australia/Sydney:20200101T090000',
  'DTEND;TZID=Australia/Sydney:20200101T100000',
  'END:VEVENT',
  'END:VCALENDAR',
].join('\r\n')

Deno.test('recurring lecture expands weekly inside the window', () => {
  const raws = parseFeed(
    FIXTURE,
    'f1',
    'uni',
    new Date('2026-08-01T00:00:00Z'),
    new Date('2026-09-01T00:00:00Z'),
  )
  const lectures = raws.filter((r) => r.uid === 'lecture-1')
  // Mondays 3, 10, 17, 24, 31 Aug
  assertEquals(lectures.length, 5)
  // 9am AEST (winter, +10) = 23:00Z previous day
  assertEquals(lectures[0].start, '2026-08-02T23:00:00.000Z')
})

Deno.test('all-day Canvas due date keeps its calendar date', () => {
  const raws = parseFeed(
    FIXTURE,
    'f1',
    'canvas',
    new Date('2026-08-01T00:00:00Z'),
    new Date('2026-09-01T00:00:00Z'),
  )
  const due = raws.find((r) => r.uid === 'event-assignment-99')
  assert(due)
  assertEquals(due.allDay, true)
  assertEquals(due.date, '2026-08-14')
})

Deno.test('events outside the window are excluded', () => {
  const raws = parseFeed(
    FIXTURE,
    'f1',
    'uni',
    new Date('2026-08-01T00:00:00Z'),
    new Date('2026-09-01T00:00:00Z'),
  )
  assertEquals(raws.find((r) => r.uid === 'ancient-1'), undefined)
})

Deno.test('garbage input throws (caller catches per feed)', () => {
  let threw = false
  try {
    parseFeed('not an ics', 'f1', 'x', new Date(), new Date())
  } catch {
    threw = true
  }
  assert(threw)
})
