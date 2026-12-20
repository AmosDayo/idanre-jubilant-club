begin;

create table club_ops.retained_test_assignment_entries (
  seq bigint primary key references public.finance_events(seq)
);
alter table club_ops.retained_test_assignment_entries enable row level security;
revoke all on club_ops.retained_test_assignment_entries from public, anon, authenticated;

create function club_ops.test_cleanup_retained_finance(target_id uuid)
returns table (assignments bigint[], reversed_dues bigint[])
language sql stable set search_path = ''
as $$
  select
    array(
      select e.seq from public.finance_events e
      where e.kind='Assign' and e.member=target_id and e.amount=0 and e.target is null
        and not exists(select 1 from public.finance_control c where c.secretary=target_id)
        and not exists(select 1 from public.finance_events ref where ref.target=e.seq)
      order by e.seq
    ),
    array(
      select e.seq from public.finance_events e
      where e.kind='Dues' and e.actor=target_id and e.member is not null and e.member<>target_id
        and exists(select 1 from public.finance_events reversal
          where reversal.target=e.seq and reversal.kind='Reverse'
            and reversal.actor is not null and reversal.actor<>target_id)
      order by e.seq
    );
$$;
revoke all on function club_ops.test_cleanup_retained_finance(uuid) from public, anon, authenticated;

create or replace view club_ops.official_finance_events as
with recursive excluded(seq) as (
  select e.seq from public.finance_events e
  where exists(select 1 from club_ops.test_accounts t where t.member=e.member)
     or exists(select 1 from club_ops.test_ledger_labels l where l.seq=e.seq)
     or exists(select 1 from club_ops.retained_test_assignment_entries r where r.seq=e.seq)
  union
  select e.seq from public.finance_events e join excluded x on e.target=x.seq
)
select e.seq,e.created_at,e.actor,e.author,e.kind,e.member,e.person,e.note,e.amount,
       e.day,e.period,e.rate,e.maturity,e.target,e.request_id,e.line
from public.finance_events e where not exists(select 1 from excluded x where x.seq=e.seq);

CREATE OR REPLACE FUNCTION club_ops.test_account_internal(target_id uuid, operation text, confirmation text, scheduler boolean)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare u uuid:=auth.uid(); p public.profiles%rowtype; ids bigint[]; result jsonb; blocked boolean; published boolean; reasons text[]:=array[]::text[]; case_ids uuid[]; retained_assignments bigint[] := array[]::bigint[]; retained_dues bigint[] := array[]::bigint[];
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
 if not scheduler and p.role='member' and exists(select 1 from club_ops.test_accounts where member=target_id) then
   select r.assignments, r.reversed_dues into retained_assignments, retained_dues
   from club_ops.test_cleanup_retained_finance(target_id) r;
 end if;
 select coalesce(array_agg(c.id),array[]::uuid[]) into case_ids from club_ops.cases c join club_ops.test_operational_labels l on l.category='case' and l.record_id=c.id join club_ops.test_accounts t on t.session_id=l.session_id where t.member=target_id and c.author=target_id and c.kind in ('Meeting','Project','Poll','Welfare','Dispute') and c.first_review is null and c.final_review is null and not exists(select 1 from club_ops.ballots b where b.issue=c.id and b.voter<>target_id);
 blocked:=(p.role<>'member' and not scheduler) or (p.role='admin' and not exists(select 1 from public.profiles a where a.role='admin' and a.id<>target_id and not exists(select 1 from club_ops.test_accounts t where t.member=a.id))) or exists(select 1 from public.finance_control where secretary=target_id)
 or exists(select 1 from club_ops.officers where person=target_id)
 or exists(select 1 from club_ops.billing where owner_id=target_id)
 or exists(select 1 from public.finance_events where member=target_id and not(seq=any(ids)) and not(seq=any(retained_assignments)))
 or exists(select 1 from public.finance_events where actor=target_id and not(seq=any(ids)) and not(seq=any(retained_assignments)) and not(seq=any(retained_dues)))
 or exists(select 1 from public.finance_events where target=any(ids) and not(seq=any(ids)))
 or exists(select 1 from public.finance_events where seq=any(ids) and day<=(select closed from public.finance_control))
 or exists(select 1 from club_ops.refunds where (requester=target_id or reviewer=target_id or posted_by=target_id) and not(receipt=any(ids)))
 or exists(select 1 from club_ops.cases where (author=target_id and not(id=any(case_ids))) or first_review=target_id or final_review=target_id)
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
 if exists(select 1 from public.finance_events where actor=target_id and not(seq=any(ids)) and not(seq=any(retained_assignments)) and not(seq=any(retained_dues))) then reasons:=array_append(reasons,'Other ledger entries posted by account require explicit test classification'); end if;
 if exists(select 1 from public.finance_events where seq=any(ids) and day<=(select closed from public.finance_control)) then reasons:=array_append(reasons,'Closed accounting period'); end if;
 if exists(select 1 from storage.objects where owner_id=target_id::text) or exists(select 1 from public.club_payment_submissions where member=target_id and proof_path is not null) then reasons:=array_append(reasons,'Stored files require storage API cleanup'); end if;
 if exists(select 1 from club_ops.cases where (author=target_id and not(id=any(case_ids))) or first_review=target_id or final_review=target_id) then reasons:=array_append(reasons,'Operational cases require classification'); end if;
 if exists(select 1 from club_ops.ballots b where b.voter=target_id and not(b.issue=any(case_ids))) then reasons:=array_append(reasons,'Voting history requires classification'); blocked:=true; end if;
 if blocked and cardinality(reasons)=0 then reasons:=array_append(reasons,'Protected or shared records require review'); end if;
 select jsonb_build_object('blocking_reasons',to_jsonb(reasons),'marked',exists(select 1 from club_ops.test_accounts where member=target_id),'blocked',blocked,
 'ledger_entries',cardinality(ids),
 'retained_assignment_entries',to_jsonb(retained_assignments),
 'retained_reversed_dues',to_jsonb(retained_dues),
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
   delete from club_ops.ballots where issue=any(case_ids);
   delete from club_ops.cases where id=any(case_ids);
   delete from public.announcements a using club_ops.test_operational_labels l,club_ops.test_accounts t where l.category='announcement' and l.record_id=a.id and l.session_id=t.session_id and t.member=target_id and a.created_by=target_id;
   delete from public.club_resources a using club_ops.test_operational_labels l,club_ops.test_accounts t where l.category='resource' and l.record_id=a.id and l.session_id=t.session_id and t.member=target_id and a.created_by=target_id;
   if exists(select 1 from club_ops.test_operational_labels l join club_ops.test_accounts t on t.session_id=l.session_id where t.member=target_id and ((l.category='case' and exists(select 1 from club_ops.cases c where c.id=l.record_id)) or (l.category='announcement' and exists(select 1 from public.announcements a where a.id=l.record_id)) or (l.category='resource' and exists(select 1 from public.club_resources a where a.id=l.record_id)))) then raise exception 'Classified operational record still exists'; end if;
   delete from club_ops.test_operational_labels l using club_ops.test_accounts t where l.session_id=t.session_id and t.member=target_id;
   delete from club_ops.refunds where receipt=any(ids);
   delete from public.club_payment_submissions where member=target_id;
   delete from club_ops.legacy where id in (select id from public.contributions where user_id=target_id);
   delete from club_ops.member_entries where member=target_id;
   delete from club_ops.distinctions where member=target_id;
   -- Historical assignments stay in the audit ledger and out of official reporting.
   insert into club_ops.retained_test_assignment_entries(seq)
   select unnest(retained_assignments)
   on conflict do nothing;
   delete from public.finance_events where seq=any(ids);
   delete from public.contributions where user_id=target_id;
   delete from public.event_attendance where member_id=target_id;
   delete from public.event_rsvps where user_id=target_id;
   delete from public.member_progress where member_id=target_id;
   delete from public.notifications where user_id=target_id or (related_id=target_id and href='/admin/test-mode');
   delete from public.pending_actions where user_id=target_id;
   delete from public.jubilant_history where owner=target_id;
   if exists(select 1 from public.finance_events where member=target_id and not(seq=any(retained_assignments))) or exists(select 1 from club_ops.refunds where receipt=any(ids) or ledger_seq=any(ids)) or exists(select 1 from public.club_payment_submissions where member=target_id) or exists(select 1 from club_ops.member_entries where member=target_id) or exists(select 1 from public.contributions where user_id=target_id) then raise exception 'Post-cleanup orphan validation failed'; end if;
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
end $function$;

commit;
