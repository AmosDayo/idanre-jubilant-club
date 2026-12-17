alter table club_ops.test_accounts add column if not exists session_id uuid not null default gen_random_uuid();
create unique index if not exists test_accounts_session_unique on club_ops.test_accounts(session_id);
create table if not exists club_ops.test_ledger_labels(seq bigint primary key references public.finance_events(seq) on delete cascade, session_id uuid not null references club_ops.test_accounts(session_id) on delete restrict, confirmed_by uuid not null, confirmed_at timestamptz not null default now());
alter table club_ops.test_ledger_labels enable row level security;
revoke all on club_ops.test_ledger_labels from public,anon,authenticated;
create or replace view club_ops.official_finance_events as
with recursive excluded(seq) as (
 select e.seq from public.finance_events e where exists(select 1 from club_ops.test_accounts t where t.member=e.member) or exists(select 1 from club_ops.test_ledger_labels l where l.seq=e.seq)
 union select e.seq from public.finance_events e join excluded x on x.seq=e.target
)
select e.* from public.finance_events e where not exists(select 1 from excluded x where x.seq=e.seq);
revoke all on club_ops.official_finance_events from public,anon,authenticated;
create trigger refresh_official_test_labels after insert or delete on club_ops.test_ledger_labels for each statement execute function club_ops.refresh_official_publication();
create or replace function public.club_test_ledger(op text, target_id uuid, receipt bigint default null, confirmation text default null) returns jsonb language plpgsql security definer set search_path='' as $$
declare u uuid:=auth.uid(); sid uuid; e public.finance_events%rowtype;
begin
 if u is null or (auth.jwt()->>'aal') is distinct from 'aal2' or not public.is_admin() or u=target_id then raise exception 'Verified independent administrator required'; end if;
 perform from public.finance_control for update;
 select session_id into strict sid from club_ops.test_accounts where member=target_id;
 if op='label' then
 if confirmation is distinct from 'CONFIRM DUMMY TRANSACTION' then raise exception 'Explicit confirmation required'; end if;
 select * into strict e from public.finance_events where seq=receipt;
 if e.actor is distinct from target_id or e.member is not null or e.kind not in ('Income','Expense','Investment') or e.target is not null or e.day<=(select closed from public.finance_control) then raise exception 'Only standalone, open-period, non-member entries posted by this test account are eligible'; end if;
 insert into club_ops.test_ledger_labels(seq,session_id,confirmed_by) values(receipt,sid,u) on conflict(seq) do nothing;
 insert into public.admin_audit_log(actor_id,actor_name,action,entity_type,entity_id,entity_label,changed_fields) select u,coalesce(full_name,'Administrator'),'UPDATE','member',target_id,'Test ledger classification',array['test_ledger',receipt::text] from public.profiles where id=u;
 elsif op<>'list' then raise exception 'Invalid operation'; end if;
 return coalesce((select jsonb_agg(jsonb_build_object('seq',f.seq,'kind',f.kind,'amount',f.amount,'note',f.note,'day',f.day,'labelled',exists(select 1 from club_ops.test_ledger_labels l where l.seq=f.seq and l.session_id=sid)) order by f.seq desc) from public.finance_events f where f.actor=target_id and f.member is null and f.kind in ('Income','Expense','Investment') and f.target is null),'[]'::jsonb);
end $$;
revoke all on function public.club_test_ledger(text,uuid,bigint,text) from public,anon;
grant execute on function public.club_test_ledger(text,uuid,bigint,text) to authenticated;
CREATE OR REPLACE FUNCTION club_ops.test_account_internal(target_id uuid, operation text, confirmation text, scheduler boolean)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare u uuid:=auth.uid(); p public.profiles%rowtype; ids bigint[]; result jsonb; blocked boolean; published boolean; reasons text[]:=array[]::text[];
begin
 if scheduler then
 select marked_by into u from club_ops.test_accounts where member=target_id and expires_at<=now() and paused_seconds is null;
 if u is null or not exists(select 1 from public.profiles where id=u and role='admin') then raise exception 'Expired account requires an existing designating administrator'; end if;
 elsif u is null or (auth.jwt()->>'aal') is distinct from 'aal2' or not public.is_admin() then raise exception 'Verified administrator required'; end if;
 if target_id=u then raise exception 'Cannot process your own account'; end if;
 perform from public.finance_control for update;
 select * into strict p from public.profiles where id=target_id for update;
 if operation='mark' then
   if confirmation is distinct from 'CONFIRM TEST ACCOUNT' then raise exception 'Explicit test designation required'; end if;
   insert into club_ops.test_accounts(member,marked_by,expires_at) values(target_id,u,now()+make_interval(hours=>(select lifespan_hours from club_ops.test_settings where singleton))) on conflict(member) do nothing;
   insert into public.admin_audit_log(actor_id,actor_name,action,entity_type,entity_id,entity_label,changed_fields)
   select u,coalesce(full_name,'Administrator'),'UPDATE','member',target_id,p.full_name,array['test_account'] from public.profiles where id=u;
 elsif operation='unmark' then
   delete from club_ops.test_accounts where member=target_id;
 elsif operation not in ('preview','cleanup') then raise exception 'Invalid operation'; end if;
 -- Only member-owned dues, levies, payments and their explicitly linked corrections.
 with recursive linked(seq) as (
 select e.seq from public.finance_events e where (e.member=target_id and e.kind in ('Dues','Levy','Payment','Refund')) or exists(select 1 from club_ops.test_ledger_labels l join club_ops.test_accounts t on t.session_id=l.session_id where l.seq=e.seq and t.member=target_id)
 union select e.seq from public.finance_events e join linked l on e.target=l.seq where e.kind in ('Reverse','Refund','Interest','Redemption')
 ) select coalesce(array_agg(seq),array[]::bigint[]) into ids from linked;
 blocked:=(p.role<>'member' and not scheduler) or (p.role='admin' and not exists(select 1 from public.profiles a where a.role='admin' and a.id<>target_id and not exists(select 1 from club_ops.test_accounts t where t.member=a.id))) or exists(select 1 from public.finance_control where secretary=target_id)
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
 if p.role<>'member' and not scheduler then reasons:=array_append(reasons,'Manual cleanup requires demotion; scheduled cleanup can handle eligible administrators'); end if;
 if exists(select 1 from public.finance_control where secretary=target_id) then reasons:=array_append(reasons,'Financial Secretary assignment must be transferred'); end if;
 if exists(select 1 from club_ops.officers where person=target_id) then reasons:=array_append(reasons,'Club officer assignment must be transferred'); end if;
 if exists(select 1 from club_ops.billing where owner_id=target_id) then reasons:=array_append(reasons,'Billing schedule owner must be transferred'); end if;
 if exists(select 1 from public.finance_events where actor=target_id and not(seq=any(ids))) then reasons:=array_append(reasons,'Other ledger entries posted by account require explicit test classification'); end if;
 if exists(select 1 from public.finance_events where seq=any(ids) and day<=(select closed from public.finance_control)) then reasons:=array_append(reasons,'Closed accounting period'); end if;
 if exists(select 1 from storage.objects where owner_id=target_id::text) or exists(select 1 from public.club_payment_submissions where member=target_id and proof_path is not null) then reasons:=array_append(reasons,'Stored files require storage API cleanup'); end if;
 if exists(select 1 from club_ops.cases where author=target_id or first_review=target_id or final_review=target_id) then reasons:=array_append(reasons,'Operational cases require classification'); end if;
 if exists(select 1 from club_ops.ballots b where b.voter=target_id) then reasons:=array_append(reasons,'Voting history requires classification'); blocked:=true; end if;
 if blocked and cardinality(reasons)=0 then reasons:=array_append(reasons,'Protected or shared records require review'); end if;
 select jsonb_build_object('blocking_reasons',to_jsonb(reasons),'marked',exists(select 1 from club_ops.test_accounts where member=target_id),'blocked',blocked,
 'ledger_entries',cardinality(ids),
 'cash_removed',coalesce(sum(case when kind in ('Payment','Income','Interest','Redemption') then amount when kind in ('Refund','Expense','Investment') then -amount else 0 end) filter(where not exists(select 1 from public.finance_events r where r.kind='Reverse' and r.target=e.seq)),0),
 'dues_removed',coalesce(sum(case when kind in ('Dues','Levy') then amount when kind='Payment' then -amount when kind='Refund' and member is not null and period is not null then amount else 0 end) filter(where not exists(select 1 from public.finance_events r where r.kind='Reverse' and r.target=e.seq)),0),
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
   if blocked then raise exception 'Cleanup blocked: %',array_to_string(reasons,'; '); end if;
   if scheduler then update public.profiles set role='member',membership_status='Suspended' where id=target_id; else update public.profiles set membership_status='Suspended' where id=target_id; end if;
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
   delete from public.notifications where user_id=target_id or (related_id=target_id and href='/admin/test-mode');
   delete from public.pending_actions where user_id=target_id;
   if exists(select 1 from public.finance_events where member=target_id) or exists(select 1 from club_ops.refunds where receipt=any(ids) or ledger_seq=any(ids)) or exists(select 1 from public.club_payment_submissions where member=target_id) or exists(select 1 from club_ops.member_entries where member=target_id) or exists(select 1 from public.contributions where user_id=target_id) then raise exception 'Post-cleanup orphan validation failed'; end if;
   update public.finance_control set revision=revision+1 where singleton;
   select exists(select 1 from club_ops.finance_publication) into published;
   if published then
     update club_ops.finance_publication set summary=(select jsonb_build_object('published',now(),
      'cash',coalesce(sum(case when kind in ('Opening','Payment','Income','Redemption','Interest') then amount when kind in ('Expense','Investment','Refund') then -amount else 0 end),0),
      'invested',coalesce(sum(case when kind='Investment' then amount when kind='Redemption' then -amount else 0 end),0),
      'outstanding',coalesce(sum(case when kind in ('Dues','Levy') then amount when kind='Payment' then -amount when kind='Refund' and member is not null and period is not null then amount else 0 end),0))
      from club_ops.official_finance_events e where not exists(select 1 from club_ops.official_finance_events r where r.kind='Reverse' and r.target=e.seq)) where singleton is true;
   end if;
   insert into public.admin_audit_log(actor_id,actor_name,action,entity_type,entity_id,entity_label,changed_fields)
   select u,coalesce(full_name,'Administrator'),'DELETE','member',target_id,p.full_name,array['test_data_cleanup',result::text] from public.profiles where id=u;
 end if;
 return result;
end $function$
;
