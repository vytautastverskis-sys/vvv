-- Vienkartinis diegimas Supabase SQL Editor. Netrina esamų lentelių ar duomenų.
begin;
create table if not exists public.vet_sync_snapshots (
  id uuid primary key,
  user_id uuid not null references auth.users(id),
  store_key text not null check (store_key in ('vet_gyvuliai_v1','vet_vaistai_v1','vet_gydymai_v1','vet_narkotiniai_v1','vet_tiekejai_v1')),
  payload jsonb not null,
  queued_at timestamptz not null,
  created_at timestamptz not null default now()
);
alter table public.vet_sync_snapshots enable row level security;
revoke all on table public.vet_sync_snapshots from public, anon, authenticated;
grant select, insert on table public.vet_sync_snapshots to authenticated;
drop policy if exists vet_snapshots_select_own on public.vet_sync_snapshots;
create policy vet_snapshots_select_own on public.vet_sync_snapshots for select to authenticated using ((select auth.uid()) = user_id);
drop policy if exists vet_snapshots_insert_own on public.vet_sync_snapshots;
create policy vet_snapshots_insert_own on public.vet_sync_snapshots for insert to authenticated with check ((select auth.uid()) = user_id);
create index if not exists vet_snapshots_user_time on public.vet_sync_snapshots(user_id, created_at desc);
commit;
