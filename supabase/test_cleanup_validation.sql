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
 select e.seq from public.finance_events e where e.member=target_id and e.kind in ('Dues','Levy','Payment','Refund')
 union select e.seq from public.finance_events e join linked l on e.target=l.seq where e.kind in ('Reverse','Refund')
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
