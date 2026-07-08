/** ICS parsing + recurrence expansion (Deno; ical.js). Kept separate from the
 * HTTP handler so `deno test` can exercise it against fixture feeds. */
import ICAL from 'npm:ical.js@2.1.0'
import type { RawEvent } from './normalize.ts'

export function parseFeed(
  body: string,
  feedId: string,
  feedLabel: string,
  windowStart: Date,
  windowEnd: Date,
): RawEvent[] {
  const raws: RawEvent[] = []
  const comp = new ICAL.Component(ICAL.parse(body))

  for (const vtz of comp.getAllSubcomponents('vtimezone')) {
    const tz = new ICAL.Timezone(vtz)
    if (!ICAL.TimezoneService.has(tz.tzid)) ICAL.TimezoneService.register(tz, tz.tzid)
  }

  type IcalEvent = InstanceType<typeof ICAL.Event>
  type IcalTime = InstanceType<typeof ICAL.Time>

  const events: IcalEvent[] = []
  const exceptions: IcalEvent[] = []
  for (const v of comp.getAllSubcomponents('vevent')) {
    const e = new ICAL.Event(v)
    if (e.isRecurrenceException()) exceptions.push(e)
    else events.push(e)
  }
  for (const ex of exceptions) {
    events.find((e) => e.uid === ex.uid)?.relateException(ex)
  }

  const push = (start: Date, end: Date | null, allDay: boolean, e: IcalEvent, time?: IcalTime) => {
    if (start > windowEnd) return
    if ((end ?? start) < windowStart) return
    const date =
      allDay && time
        ? `${time.year}-${String(time.month).padStart(2, '0')}-${String(time.day).padStart(2, '0')}`
        : undefined
    raws.push({
      uid: e.uid ?? 'no-uid',
      summary: e.summary ?? '',
      start: start.toISOString(),
      end: end?.toISOString(),
      allDay,
      date,
      feedId,
      feedLabel,
    })
  }

  for (const e of events) {
    try {
      if (e.isRecurring()) {
        const iter = e.iterator()
        let next: IcalTime | null
        let guard = 0
        while ((next = iter.next()) && guard++ < 1000) {
          const occ = e.getOccurrenceDetails(next)
          const start = occ.startDate.toJSDate()
          if (start > windowEnd) break
          push(start, occ.endDate?.toJSDate() ?? null, occ.startDate.isDate, e, occ.startDate)
        }
      } else if (e.startDate) {
        push(
          e.startDate.toJSDate(),
          e.endDate?.toJSDate() ?? null,
          e.startDate.isDate,
          e,
          e.startDate,
        )
      }
    } catch {
      // one malformed event never takes down the feed
    }
  }
  return raws
}
