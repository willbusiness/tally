/**
 * Backup sync endpoint. The sync code is the identity: rows are keyed by its
 * SHA-256, written only through this function (service role). Ops:
 *   POST { key, op: 'pull' }        → { blob | null }
 *   POST { key, op: 'push', blob }  → { ok: true }
 */
import { createClient } from 'npm:@supabase/supabase-js@2'

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

const MAX_BLOB_BYTES = 4 * 1024 * 1024

const admin = createClient(
  Deno.env.get('SUPABASE_URL')!,
  Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
)

async function sha256(s: string): Promise<string> {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s))
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('')
}

function bad(status: number, msg: string): Response {
  return new Response(JSON.stringify({ error: msg }), {
    status,
    headers: { ...CORS, 'content-type': 'application/json' },
  })
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS })
  if (req.method !== 'POST') return bad(405, 'method not allowed')

  let body: { key?: string; op?: string; blob?: unknown }
  try {
    body = await req.json()
  } catch {
    return bad(400, 'bad json')
  }

  const key = body.key
  if (typeof key !== 'string' || key.length < 20 || key.length > 200) {
    return bad(400, 'bad key')
  }
  const keyHash = await sha256(key)

  if (body.op === 'pull') {
    const { data, error } = await admin
      .from('sync_data')
      .select('blob, updated_at')
      .eq('key_hash', keyHash)
      .maybeSingle()
    if (error) return bad(500, 'storage error')
    return new Response(JSON.stringify({ blob: data?.blob ?? null }), {
      headers: { ...CORS, 'content-type': 'application/json' },
    })
  }

  if (body.op === 'push') {
    if (body.blob == null) return bad(400, 'missing blob')
    if (JSON.stringify(body.blob).length > MAX_BLOB_BYTES) return bad(413, 'too large')
    const { error } = await admin.from('sync_data').upsert({
      key_hash: keyHash,
      blob: body.blob,
      updated_at: new Date().toISOString(),
    })
    if (error) return bad(500, 'storage error')
    return new Response(JSON.stringify({ ok: true }), {
      headers: { ...CORS, 'content-type': 'application/json' },
    })
  }

  return bad(400, 'bad op')
})
