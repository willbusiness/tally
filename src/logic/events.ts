/**
 * Calendar client. Asks the ICS function for merged, normalized events and
 * caches the last good answer in IndexedDB. Offline or failing feeds serve
 * the cache — a calendar problem is never an error wall, never even a toast.
 */
import { db, getKV, setKV } from '../db/db'
import type { EventCache } from '../db/types'

const THROTTLE_MS = 30 * 60 * 1000

const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL as string | undefined
const SUPABASE_ANON_KEY = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined

export function calendarConfigured(): boolean {
  return Boolean(SUPABASE_URL && SUPABASE_ANON_KEY)
}

let inFlight: Promise<void> | null = null

export function refreshEvents(force = false): Promise<void> {
  if (inFlight) return inFlight
  inFlight = doRefresh(force).finally(() => {
    inFlight = null
  })
  return inFlight
}

async function doRefresh(force: boolean): Promise<void> {
  try {
    if (!calendarConfigured() || !navigator.onLine) return
    const feeds = (await db.feeds.toArray()).filter((f) => !f.deletedAt)
    if (feeds.length === 0) {
      await setKV('eventCache', { fetchedAt: Date.now(), events: [] } satisfies EventCache)
      return
    }
    const last = await getKV<number>('eventsFetchedAt')
    if (!force && last && Date.now() - last < THROTTLE_MS) return

    const res = await fetch(`${SUPABASE_URL}/functions/v1/ics`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        apikey: SUPABASE_ANON_KEY!,
        authorization: `Bearer ${SUPABASE_ANON_KEY!}`,
      },
      body: JSON.stringify({
        feeds: feeds.map((f) => ({ id: f.id, url: f.url, label: f.label })),
      }),
      signal: AbortSignal.timeout(15_000),
    })
    if (!res.ok) return // silent — cache keeps serving
    const data = (await res.json()) as { events: EventCache['events'] }
    if (!Array.isArray(data.events)) return
    await setKV('eventCache', { fetchedAt: Date.now(), events: data.events } satisfies EventCache)
    await setKV('eventsFetchedAt', Date.now())
  } catch {
    // degrade silently; the cached events remain
  }
}
