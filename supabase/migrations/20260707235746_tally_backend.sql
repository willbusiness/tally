-- Tally backend: one mirror row per user (the durability guarantee) and a
-- server-side ICS cache. Nothing else.

-- Per-user snapshot mirror. The device is authoritative; this is the backup
-- that survives iOS evicting local storage.
create table public.user_data (
  user_id uuid primary key references auth.users (id) on delete cascade,
  blob jsonb not null,
  updated_at timestamptz not null default now()
);

alter table public.user_data enable row level security;

create policy "own row select" on public.user_data
  for select to authenticated
  using ((select auth.uid()) = user_id);

create policy "own row insert" on public.user_data
  for insert to authenticated
  with check ((select auth.uid()) = user_id);

create policy "own row update" on public.user_data
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy "own row delete" on public.user_data
  for delete to authenticated
  using ((select auth.uid()) = user_id);

-- Raw ICS bodies cached by the edge function (stale-while-revalidate, and
-- served stale on upstream failure so a flaky feed never surfaces an error).
-- RLS enabled with no policies: only the service-role edge function touches it.
create table public.feed_cache (
  url_hash text primary key,
  body text not null,
  fetched_at timestamptz not null default now()
);

alter table public.feed_cache enable row level security;
