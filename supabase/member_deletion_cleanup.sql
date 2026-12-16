-- Run after operations.sql and the office assignment updates. Preserve finance_events.
-- Remove stale assignments when a profile disappears; cascade already removes club_ops.officers.
begin;
create or replace function club_ops.clear_deleted_member_assignments()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  update public.finance_control set secretary = case when secretary = old.id then null else secretary end,
    revision = revision + 1 where singleton;
  delete from club_ops.billing where owner_id = old.id;
  return old;
end $$;
revoke all on function club_ops.clear_deleted_member_assignments() from public, anon, authenticated;
drop trigger if exists clear_deleted_member_assignments on public.profiles;
create trigger clear_deleted_member_assignments after delete on public.profiles
for each row execute function club_ops.clear_deleted_member_assignments();
update public.finance_control c set secretary = null, revision = revision + 1
where c.secretary is not null and not exists (select 1 from public.profiles p where p.id = c.secretary);
delete from club_ops.billing b where not exists (select 1 from public.profiles p where p.id = b.owner_id);
commit;
