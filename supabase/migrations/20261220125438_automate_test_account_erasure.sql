begin;

-- Run Test account erasure exclusively from the existing expiry job.
CREATE OR REPLACE FUNCTION club_ops.test_account_internal(target_id uuid, operation text, confirmation text, scheduler boolean)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare u uuid:=auth.uid(); p public.profiles%rowtype; ids bigint[]; result jsonb; blocked boolean; published boolean; reasons text[]:=array[]::text[]; case_ids uuid[]; retained_assignments bigint[] := array[]::bigint[]; retained_dues bigint[] := array[]::bigint[];
begin
 perform from public.finance_control for update;
 if scheduler then
   -- The verified designation authorizes cleanup even if its creator later leaves.
   if operation is distinct from 'cleanup' then raise exception 'Invalid scheduled operation'; end if;
   select marked_by into u from club_ops.test_accounts
   where member=target_id and expires_at<=now() and paused_seconds is null
   for update;
   if not found then raise exception 'Only expired, unpaused Test accounts qualify'; end if;
 else
   if u is null or (auth.jwt()->>'aal') is distinct from 'aal2' or not public.is_admin() then raise exception 'Verified administrator required'; end if;
   if target_id=u then raise exception 'Cannot process your own account'; end if;
   if operation='cleanup' then raise exception 'Test accounts are erased automatically after expiry'; end if;
 end if;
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
 if p.role='member' and exists(select 1 from club_ops.test_accounts where member=target_id) then
   select r.assignments, r.reversed_dues into retained_assignments, retained_dues
   from club_ops.test_cleanup_retained_finance(target_id) r;
 end if;
 select coalesce(array_agg(c.id),array[]::uuid[]) into case_ids from club_ops.cases c join club_ops.test_operational_labels l on l.category='case' and l.record_id=c.id join club_ops.test_accounts t on t.session_id=l.session_id where t.member=target_id and c.author=target_id and c.kind in ('Meeting','Project','Poll','Welfare','Dispute') and c.first_review is null and c.final_review is null and not exists(select 1 from club_ops.ballots b where b.issue=c.id and b.voter<>target_id);
 blocked:=(p.role='admin' and not exists(select 1 from public.profiles a where a.role='admin' and a.id<>target_id and not exists(select 1 from club_ops.test_accounts t where t.member=a.id))) or exists(select 1 from public.finance_control where secretary=target_id)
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
 if p.role='admin' and not exists(select 1 from public.profiles a where a.role='admin' and a.id<>target_id and not exists(select 1 from club_ops.test_accounts t where t.member=a.id)) then reasons:=array_append(reasons,'An official administrator must remain'); end if;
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
   update public.profiles set role='member',membership_status='Suspended' where id=target_id;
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
   delete from public.notifications where user_id=target_id or (related_id=target_id and href in ('/admin/test-mode','/admin/members'));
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
   values(u,'Scheduled Test account cleanup','DELETE','member',target_id,p.full_name,array['test_data_cleanup',result::text]);
 end if;
 return result;
end $function$;

CREATE OR REPLACE FUNCTION club_ops.run_test_expiry()
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare t record; r jsonb; cleaned integer:=0; failed integer:=0; msg text;
begin
 perform from public.finance_control for update;
 for t in select * from club_ops.test_accounts where expires_at is not null and paused_seconds is null and expires_at<=now()+interval '24 hours' for update loop
 if t.expires_at>now() then
 if t.warned_expiry is distinct from t.expires_at then
 insert into public.notifications(user_id,type,related_id,title,body,href) select p.id,'announcement',t.member,'Test account expires soon','A designated test account expires within 24 hours. Review or extend its lifespan.','/admin/members' from public.profiles p where p.role='admin' and not exists(select 1 from club_ops.test_accounts z where z.member=p.id) on conflict(user_id,type,related_id) do update set title=excluded.title,body=excluded.body,read_at=null,created_at=now();
 update club_ops.test_accounts set warned_expiry=t.expires_at where member=t.member;
 end if;
 else
 begin
 r:=club_ops.test_account_internal(t.member,'cleanup','DELETE TEST DATA',true);
 -- SQL auth deletion is atomic with ledger cleanup; storage-owned accounts are blocked above.
 delete from auth.users where id=t.member;
 if not found then raise exception 'Auth account missing'; end if;
 insert into club_ops.test_cleanup_history(member,outcome,details) values(t.member,'Completed',r);
 cleaned:=cleaned+1;
 exception when others then
 msg:=sqlerrm;
 update club_ops.test_accounts set last_error=msg where member=t.member;
 if t.last_error is distinct from msg then insert into club_ops.test_cleanup_history(member,outcome,details) values(t.member,'Blocked',jsonb_build_object('error',msg)); end if;
 failed:=failed+1;
 end;
 end if;
 end loop;
 return jsonb_build_object('cleaned',cleaned,'blocked',failed);
end $function$;

commit;
