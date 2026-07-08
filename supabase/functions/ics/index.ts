/**
 * ICS proxy + normalizer. POST { feeds: [{id, url, label}] } →
 * { events: NormalizedEvent[] } for a window of [now−14d, now+90d].
 *
 * Caching: raw ICS bodies live in feed_cache for 30 minutes; any upstream
 * failure serves the last cached body regardless of age. A broken feed
 * degrades to slightly stale data — never to an error the client must show.
 */
import { createClient } from 'npm:@supabase/supabase-js@2'
import { normalizeEvents, type RawEvent } from './normalize.ts'
import { parseFeed } from './parse.ts'

const CACHE_TTL_MS = 30 * 60 * 1000
const WINDOW_BACK_DAYS = 14
const WINDOW_AHEAD_DAYS = 90
const MAX_FEEDS = 8
const MAX_BODY_BYTES = 5 * 1024 * 1024

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

const admin = createClient(
  Deno.env.get('SUPABASE_URL')!,
  Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
)

async function sha256(s: string): Promise<string> {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s))
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('')
}

/** Fetch a feed body with cache + serve-stale-on-error. Returns null only if
 * the feed has never once succeeded. */
async function fetchFeedBody(url: string): Promise<string | null> {
  const hash = await sha256(url)
  const { data: cached } = await admin
    .from('feed_cache')
    .select('body, fetched_at')
    .eq('url_hash', hash)
    .maybeSingle()

  const fresh = cached && Date.now() - new Date(cached.fetched_at).getTime() < CACHE_TTL_MS
  if (fresh) return cached.body

  try {
    const res = await fetch(url, {
      signal: AbortSignal.timeout(10_000),
      headers: { 'user-agent': 'tally-ics/1.0' },
      redirect: 'follow',
    })
    if (!res.ok) throw new Error(`upstream ${res.status}`)
    const body = await res.text()
    if (body.length > MAX_BODY_BYTES || !body.includes('BEGIN:VCALENDAR')) {
      throw new Error('not an ICS body')
    }
    await admin
      .from('feed_cache')
      .upsert({ url_hash: hash, body, fetched_at: new Date().toISOString() })
    return body
  } catch {
    return cached?.body ?? null
  }
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS })
  if (req.method !== 'POST') {
    return new Response('method not allowed', { status: 405, headers: CORS })
  }

  let feeds: { id: string; url: string; label: string }[]
  try {
    const body = await req.json()
    feeds = (body.feeds ?? []).slice(0, MAX_FEEDS)
  } catch {
    return new Response(JSON.stringify({ events: [] }), {
      headers: { ...CORS, 'content-type': 'application/json' },
    })
  }

  const now = Date.now()
  const windowStart = new Date(now - WINDOW_BACK_DAYS * 864e5)
  const windowEnd = new Date(now + WINDOW_AHEAD_DAYS * 864e5)

  const raws: RawEvent[] = []
  await Promise.all(
    feeds.map(async (f) => {
      if (!/^https?:\/\//i.test(f.url ?? '')) return
      const body = await fetchFeedBody(f.url)
      if (!body) return
      try {
        raws.push(...parseFeed(body, f.id, f.label ?? '', windowStart, windowEnd))
      } catch {
        // unparseable feed → contributes nothing, silently
      }
    }),
  )

  return new Response(JSON.stringify({ events: normalizeEvents(raws) }), {
    headers: { ...CORS, 'content-type': 'application/json' },
  })
})
