# Tally

A ledger that makes days count. Strava for days: declare 2–4 win conditions in the morning, tick them as they fall, win the day. A contribution heatmap and a lifetime counter that only ever goes up. No streaks, no guilt, no accounts.

- **Offline-first PWA** — IndexedDB (Dexie) is the source of truth; the app works fully offline except calendar refresh.
- **3am day boundary** (Australia/Sydney by default) — a 12:30am tick still wins *today*.
- **Calendar feeds** — paste ICS URLs (university timetable, Canvas deadlines, work roster); a Supabase Edge Function fetches, parses, dedupes and normalizes them, serving stale on any upstream failure.
- **Backup without an account** — a long random sync code is the identity. Data mirrors to a Supabase row keyed by the code's SHA-256; paste the code on any device to restore everything.

## Develop

```sh
npm install
cp .env.local.example .env.local   # supply VITE_SUPABASE_URL + VITE_SUPABASE_ANON_KEY
npm run dev
npm test                            # vitest: day engine, merge, ICS normalizer
npx playwright test                 # e2e: core loop, 3am boundary, return rule, guilt audit
E2E_SYNC=1 npx playwright test      # + real eviction/restore round-trip
```

## Deploy

```sh
TALLY_BASE=/tally/ npm run build    # GitHub Pages subpath build
supabase db push && supabase functions deploy ics sync
```
