-- ============================================================
-- EcomResearch Pro — Supabase persistence schema
-- Run this once in: Supabase Dashboard → SQL Editor → New query → Run
-- ============================================================

create table if not exists public.ecom_store (
  id          text primary key,
  data        jsonb not null,
  updated_at  timestamptz not null default now()
);

-- Only the service_role key (server-side) can touch this table.
-- Row Level Security ON + no public policies = browser/anon key has zero access.
alter table public.ecom_store enable row level security;

drop policy if exists "service role full access" on public.ecom_store;
create policy "service role full access"
  on public.ecom_store
  for all
  to service_role
  using (true)
  with check (true);

-- The app upserts a single row with id = 'singleton'
insert into public.ecom_store (id, data)
values ('singleton', '{}'::jsonb)
on conflict (id) do nothing;

-- Handy view for debugging in the dashboard
create or replace view public.ecom_store_debug as
select
  id,
  updated_at,
  jsonb_array_length(coalesce(data->'users', '[]'::jsonb))                as users,
  jsonb_array_length(coalesce(data->'savedProducts', '[]'::jsonb))         as saved_products,
  (select count(*) from jsonb_object_keys(coalesce(data->'userSavedProducts', '{}'::jsonb))) as user_watchlists,
  (select count(*) from jsonb_object_keys(coalesce(data->'ownerSessions', '{}'::jsonb)))     as vip_sessions,
  (select count(*) from jsonb_object_keys(coalesce(data->'asinCache', '{}'::jsonb)))         as cached_asins
from public.ecom_store;
