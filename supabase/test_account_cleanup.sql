-- Test account designation is stored separately from editable profiles.
create table if not exists club_ops.test_accounts (
 member uuid primary key references public.profiles(id) on delete cascade,
 marked_by uuid not null, marked_at timestamptz not null default now()
);
alter table club_ops.test_accounts enable row level security;
revoke all on club_ops.test_accounts from public,anon,authenticated;
create or replace function public.club_test_account(target_id uuid, operation text, confirmation text default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare u uuid:=auth.uid(); p public.profiles%rowtype; ids bigint[]; result jsonb; blocked boolean; published boolean;
begin
 if u is null or (auth.jwt()->>'aal') is distinct from 'aal2' or not public.is_admin() then raise exception 'Verified administrator required'; end if;
 if target_id=u then raise exception 'Cannot process your own account'; end if;
 perform from public.finance_control for update;
 select * into strict p from public.profiles where id=target_id for update;
 if operation='mark' then
   if confirmation is distinct from 'CONFIRM TEST ACCOUNT' then raise exception 'Explicit test designation required'; end if;
   insert into club_ops.test_accounts(member,marked_by) values(target_id,u) on conflict(member) do nothing;
   insert into public.admin_audit_log(actor_id,actor_name,action,entity_type,entity_id,entity_label,changed_fields)
   select u,coalesce(full_name,'Administrator'),'UPDATE','member',target_id,p.full_name,array['test_account'] from public.profiles where id=u;
 elsif operation='unmark' then
   delete from club_ops.test_accounts where member=target_id;
 elsif operation not in ('preview','cleanup') then raise exception 'Invalid operation'; end if;
 -- Only member-owned dues, levies, payments and their explicitly linked corrections.
 with recursive linked(seq) as (
 select e.seq from public.finance_events e where e.member=target_id and e.kind in ('Dues','Levy','Payment','Refund')
 union select e.seq from public.finance_events e join linked l on e.target=l.seq where e.kind in ('Reverse','Refund')
 ) select coalesce(array_agg(seq),array[]::bigint[]) into ids from linked;
 blocked:=p.role<>'member' or exists(select 1 from public.finance_control where secretary=target_id)
 or exists(select 1 from club_ops.officers where person=target_id)
 or exists(select 1 from club_ops.billing where owner_id=target_id)
 or exists(select 1 from public.finance_events where member=target_id and not(seq=any(ids)))
 or exists(select 1 from public.finance_events where actor=target_id and not(seq=any(ids)))
 or exists(select 1 from public.finance_events where target=any(ids) and not(seq=any(ids)))
 or exists(select 1 from public.finance_events where seq=any(ids) and day<=(select closed from public.finance_control))
 or exists(select 1 from club_ops.refunds where (requester=target_id or reviewer=target_id or posted_by=target_id) and not(receipt=any(ids)))
 or exists(select 1 from club_ops.cases where author=target_id or first_review=target_id or final_review=target_id)
 or exists(select 1 from public.club_payment_submissions where reviewer=target_id and member<>target_id)
 or exists(select 1 from club_ops.member_entries where (author=target_id or reviewer=target_id) and member<>target_id)
 or exists(select 1 from storage.objects where owner_id=target_id::text)
 or exists(select 1 from public.club_payment_submissions where member=target_id and proof_path is not null)
 or exists(select 1 from public.finance_events e where e.seq=any(ids) and e.member is not null and e.member<>target_id)
 or exists(select 1 from public.finance_events e where e.request_id in (select ledger_token from public.club_payment_submissions where member=target_id) and not(e.seq=any(ids)));
 select jsonb_build_object('marked',exists(select 1 from club_ops.test_accounts where member=target_id),'blocked',blocked,
 'ledger_entries',cardinality(ids),
 'cash_removed',coalesce(sum(case when kind='Payment' then amount when kind='Refund' then -amount else 0 end) filter(where not exists(select 1 from public.finance_events r where r.kind='Reverse' and r.target=e.seq)),0),
 'dues_removed',coalesce(sum(case when kind in ('Dues','Levy') then amount when kind='Payment' then -amount when kind='Refund' then amount else 0 end) filter(where not exists(select 1 from public.finance_events r where r.kind='Reverse' and r.target=e.seq)),0),
 'refunds',(select count(*) from club_ops.refunds where receipt=any(ids)),
 'submissions',(select count(*) from public.club_payment_submissions where member=target_id),
 'contributions',(select count(*) from public.contributions where user_id=target_id),
 'attendance',(select count(*) from public.event_attendance where member_id=target_id),
 'rsvps',(select count(*) from public.event_rsvps where user_id=target_id),
 'progress',(select count(*) from public.member_progress where member_id=target_id),
 'notifications',(select count(*) from public.notifications where user_id=target_id))
 into result from public.finance_events e where seq=any(ids);
 if operation='cleanup' then
   if confirmation is distinct from 'DELETE TEST DATA' or not exists(select 1 from club_ops.test_accounts where member=target_id) then raise exception 'Test designation and deletion confirmation required'; end if;
   if blocked then raise exception 'Cleanup blocked: administrator, officer, closed-period, stored-file or shared operational records require manual review'; end if;
   update public.profiles set membership_status='Suspended' where id=target_id;
   delete from club_ops.refunds where receipt=any(ids);
   delete from public.club_payment_submissions where member=target_id;
   delete from club_ops.legacy where id in (select id from public.contributions where user_id=target_id);
   delete from club_ops.member_entries where member=target_id;
   delete from club_ops.distinctions where member=target_id;
   delete from public.finance_events where seq=any(ids);
   delete from public.contributions where user_id=target_id;
   delete from public.event_attendance where member_id=target_id;
   delete from public.event_rsvps where user_id=target_id;
   delete from public.member_progress where member_id=target_id;
   delete from public.notifications where user_id=target_id;
   delete from public.pending_actions where user_id=target_id;
   update public.finance_control set revision=revision+1 where singleton;
   select exists(select 1 from club_ops.finance_publication) into published;
   if published then
     update club_ops.finance_publication set summary=(select jsonb_build_object('published',now(),
      'cash',coalesce(sum(case when kind in ('Opening','Payment','Income','Redemption','Interest') then amount when kind in ('Expense','Investment','Refund') then -amount else 0 end),0),
      'invested',coalesce(sum(case when kind='Investment' then amount when kind='Redemption' then -amount else 0 end),0),
      'outstanding',coalesce(sum(case when kind in ('Dues','Levy') then amount when kind='Payment' then -amount when kind='Refund' and member is not null and period is not null then amount else 0 end),0))
      from public.finance_events e where not exists(select 1 from public.finance_events r where r.kind='Reverse' and r.target=e.seq));
   end if;
   insert into public.admin_audit_log(actor_id,actor_name,action,entity_type,entity_id,entity_label,changed_fields)
   select u,coalesce(full_name,'Administrator'),'DELETE','member',target_id,p.full_name,array['test_data_cleanup',result::text] from public.profiles where id=u;
 end if;
 return result;
end $$;
revoke all on function public.club_test_account(uuid,text,text) from public,anon;
grant execute on function public.club_test_account(uuid,text,text) to authenticated;
