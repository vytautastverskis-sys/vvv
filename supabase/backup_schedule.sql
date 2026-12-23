-- Independent backup metadata; never alters existing journals or synchronization tables.
begin;
create table if not exists public.vet_backup_state_v1 (
  user_id uuid primary key references auth.users(id),
  device_id uuid not null,
  enabled boolean not null default false,
  blocked boolean not null default false,
  revision bigint not null default 0,
  lease_id uuid,
  lease_until timestamptz,
  state jsonb not null check (jsonb_typeof(state)='object')
);
alter table public.vet_backup_state_v1 enable row level security;
revoke all on table public.vet_backup_state_v1 from public, anon, authenticated;
grant select,insert,update on table public.vet_backup_state_v1 to service_role;
-- Monthly files are created via the private Storage API by the authenticated Edge Function.
-- A restrictive policy prevents direct client access even if broader policies exist on other buckets.
do $$
begin
  if not exists (select 1 from pg_policies where schemaname='storage' and tablename='objects' and policyname='vet_monthly_backup_server_only_v1') then
    create policy vet_monthly_backup_server_only_v1 on storage.objects as restrictive
      for all to anon, authenticated
      using (bucket_id <> 'vet-monthly-backups-v1')
      with check (bucket_id <> 'vet-monthly-backups-v1');
  end if;
end $$;
notify pgrst, 'reload schema';
commit;
