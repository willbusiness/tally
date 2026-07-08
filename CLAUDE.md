# Tally — working notes

Personal daily-ledger PWA ("Strava for days"). The product spec lives in
`app-product-brief.md` (untracked, personal — never commit or publish it).

## Non-negotiables (audit every change against these)
- No streaks, no red anywhere, no failed/guilt states, no notifications,
  no time-blocking, no XP, no login walls, no onboarding.
- A day is **won or blank**; blank renders identically to a future day.
- App-day boundary is **3:00am** (default TZ Australia/Sydney) — all day
  logic goes through `src/lib/day-engine.ts`, nothing else touches dates.
- The return rule: after any gap the app opens like any other morning.
- Friction budgets: morning ≤ 60s, capture ≤ 5s, tick ≤ 5s.

## Commands
- `npm run dev` / `npm run build` (set `TALLY_BASE=/tally/` for Pages)
- `npm test` — vitest (day engine, snapshot merge, ICS normalizer)
- `npx playwright test` — e2e; add `E2E_SYNC=1` for the real cloud
  eviction/restore round trip
- `DENO_NO_PACKAGE_JSON=1 deno test --allow-net --allow-read supabase/functions/ics/parse_test.ts`
- `bash scripts/deploy-pages.sh` — build + publish to gh-pages
- `node scripts/shot.mjs` — 375px state screenshots (needs dev server on :5199)

## Backend (Supabase project `tally`, ref oprbheoooxzsvxzlkxmk, Sydney)
- `supabase/functions/ics` — ICS proxy: fetch → parse (ical.js) → normalize
  → dedupe; `feed_cache` table serves stale on any upstream failure.
- `supabase/functions/sync` — backup by **sync code** (no accounts): row in
  `sync_data` keyed by SHA-256 of the code; service-role only, RLS closed.
- Deploy: `supabase db push`, `supabase functions deploy ics sync`.
- DB password: `.supabase-db-password` (untracked). Client env: `.env.local`.

## Architecture notes
- Dexie (IndexedDB) is the source of truth; all mutations in
  `src/db/mutations.ts` (stamps `updatedAt`, recomputes `won`, marks dirty).
- Sync = pull → LWW merge (`src/logic/snapshot.ts`) → push; same merge path
  powers file import. Tombstones via `deletedAt`.
- Voice lines live in `src/logic/voice.ts` — dry Australian register, under
  10 words, no exclamation marks. Never add corporate/cheerleader copy.
