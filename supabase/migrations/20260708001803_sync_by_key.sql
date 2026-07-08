-- Backup moves from email-OTP identity to an unguessable sync code
-- (no accounts — the code IS the identity). The row is keyed by the code's
-- SHA-256; only the service-role sync function can touch it.

drop table if exists public.user_data;

create table public.sync_data (
  key_hash text primary key,
  blob jsonb not null,
  updated_at timestamptz not null default now()
);

-- RLS on, zero policies: unreachable via the Data API by design.
alter table public.sync_data enable row level security;
