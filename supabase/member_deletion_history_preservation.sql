-- Preserve original member and officer UUIDs in historical records after account removal.
-- Current write RPCs continue to validate active membership and officer permissions.
begin;
alter table club_ops.distinctions drop constraint distinctions_member_fkey;
alter table club_ops.member_entries drop constraint member_entries_member_fkey;
alter table public.club_meeting_drafts drop constraint club_meeting_drafts_updated_by_fkey;
alter table public.club_payment_submissions drop constraint club_payment_submissions_member_fkey,
 drop constraint club_payment_submissions_reviewer_fkey;
create or replace function club_ops.close_deleted_member_pending_records()
returns trigger language plpgsql security definer set search_path='' as $$
begin
 update club_ops.member_entries set stage='Declined',reviewed=now() where member=old.id and stage='Pending';
 update public.club_payment_submissions set status='Rejected',reviewed_at=now(),decision='Account removed; payment requires independent reconciliation.' where member=old.id and status='Pending';
 return old;
end $$;
revoke all on function club_ops.close_deleted_member_pending_records() from public,anon,authenticated;
create trigger close_deleted_member_pending_records before delete on public.profiles
for each row execute function club_ops.close_deleted_member_pending_records();
commit;
