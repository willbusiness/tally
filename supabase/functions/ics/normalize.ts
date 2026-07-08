/**
 * Pure normalization of parsed ICS events: readable titles out of noisy
 * university/Canvas/roster feeds, deadline detection, cross-feed dedupe.
 * No Deno APIs — unit-tested from vitest, imported by the Deno function.
 */

export interface RawEvent {
  uid: string
  summary: string
  description?: string
  start: string // ISO instant
  end?: string
  allDay: boolean
  date?: string // 'YYYY-MM-DD' for all-day events
  feedId: string
  feedLabel: string
}

export interface NormalizedEvent {
  id: string
  title: string
  subtitle?: string
  start: string
  end?: string
  allDay: boolean
  date?: string
  kind: 'event' | 'deadline'
  feedId: string
}

const ENTITIES: Record<string, string> = {
  '&amp;': '&',
  '&lt;': '<',
  '&gt;': '>',
  '&quot;': '"',
  '&#39;': "'",
  '&apos;': "'",
  '&nbsp;': ' ',
}

export function decodeEntities(s: string): string {
  return s
    .replace(/&(?:amp|lt|gt|quot|#39|apos|nbsp);/g, (m) => ENTITIES[m] ?? m)
    .replace(/&#(\d+);/g, (_, n: string) => String.fromCharCode(Number(n)))
}

function tidy(s: string): string {
  return decodeEntities(s).replace(/\\([,;])/g, '$1').replace(/\s+/g, ' ').trim()
}

const COURSE_CODE = /^([A-Z]{4}\d{4})[A-Z0-9_.-]*\s*[-–:.]?\s*/
const SESSION_WORD =
  /\b(lecture|tutorial|tut|lab|laboratory|practical|prac|seminar|workshop|studio|drop-?in)\b\s*\d*\s*$/i
const TRAILING_BRACKET = /\s*[[(]([^\][()]{2,40})[)\]]\s*$/

/** "MTRX1702 Mechatronics 1 Lecture 01" → title "Mechatronics 1", subtitle "Lecture · MTRX1702" */
export function cleanTitle(rawSummary: string): { title: string; subtitle?: string } {
  let s = tidy(rawSummary)
  if (!s) return { title: 'Untitled' }

  let code: string | undefined
  const codeMatch = s.match(COURSE_CODE)
  if (codeMatch) {
    code = codeMatch[1]
    s = s.slice(codeMatch[0].length).trim()
  }

  let session: string | undefined
  const sessionMatch = s.match(SESSION_WORD)
  if (sessionMatch) {
    session = sessionMatch[1]
    session = session.charAt(0).toUpperCase() + session.slice(1).toLowerCase()
    s = s.slice(0, sessionMatch.index).replace(/[-–:.,]\s*$/, '').trim()
  }

  // Canvas style: "Report draft [MTRX1702]" — bracket noise becomes subtitle
  let bracket: string | undefined
  const bracketMatch = s.match(TRAILING_BRACKET)
  if (bracketMatch) {
    bracket = bracketMatch[1].trim()
    s = s.slice(0, bracketMatch.index).trim()
  }

  const title = s || session || code || 'Untitled'
  const subParts = [
    s ? session : undefined, // session only if it didn't become the title
    code,
    bracket && bracket !== code ? bracket : undefined,
  ].filter(Boolean)
  return { title, subtitle: subParts.length ? subParts.join(' · ') : undefined }
}

export function isDeadline(raw: RawEvent): boolean {
  if (/canvas|deadline|due/i.test(raw.feedLabel)) return true
  if (/assignment|event-assignment/i.test(raw.uid)) return true
  if (/\bdue\b/i.test(raw.summary)) return true
  return false
}

export function normalizeEvents(raws: RawEvent[]): NormalizedEvent[] {
  const out: NormalizedEvent[] = []
  const seen = new Set<string>()
  for (const raw of raws) {
    const { title, subtitle } = cleanTitle(raw.summary)
    // Same thing appearing in two feeds (e.g. a shift on the roster and in
    // the uni calendar) collapses to one row.
    const dedupeKey = `${title.toLowerCase()}|${raw.allDay ? raw.date : raw.start.slice(0, 16)}`
    if (seen.has(dedupeKey)) continue
    seen.add(dedupeKey)
    out.push({
      id: `${raw.feedId}:${raw.uid}:${raw.start}`,
      title,
      subtitle,
      start: raw.start,
      end: raw.end,
      allDay: raw.allDay,
      date: raw.date,
      kind: isDeadline(raw) ? 'deadline' : 'event',
      feedId: raw.feedId,
    })
  }
  return out.sort((a, b) => a.start.localeCompare(b.start))
}
