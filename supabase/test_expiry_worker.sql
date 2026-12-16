create or replace function club_ops.test_account_internal(target_id uuid, operation text, confirmation text, scheduler boolean)
returns jsonb language plpgsql security definer set search_path='' as $$
declare u uuid:=auth.uid(); p public.profiles%rowtype; ids bigint[]; result jsonb; blocked boolean; published boolean;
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

revoke all on function club_ops.test_account_internal(uuid,text,text,boolean) from public,anon,authenticated;
create or replace function public.club_test_account(target_id uuid, operation text, confirmation text default null)
returns jsonb language sql security definer set search_path='' as $$ select club_ops.test_account_internal(target_id,operation,confirmation,false) $$;
revoke all on function public.club_test_account(uuid,text,text) from public,anon;
grant execute on function public.club_test_account(uuid,text,text) to authenticated;
alter table club_ops.test_accounts add column if not exists warned_expiry timestamptz;
create table if not exists club_ops.test_cleanup_history(id bigint generated always as identity primary key, member uuid not null, outcome text not null, details jsonb not null, happened_at timestamptz not null default now());
alter table club_ops.test_cleanup_history enable row level security;
revoke all on club_ops.test_cleanup_history from public,anon,authenticated;
create or replace function club_ops.run_test_expiry() returns jsonb language plpgsql security definer set search_path='' as $$
declare t record; r jsonb; cleaned integer:=0; failed integer:=0; msg text;
begin
 perform from public.finance_control for update;
 for t in select * from club_ops.test_accounts where expires_at is not null and paused_seconds is null and expires_at<=now()+interval '24 hours' for update loop
 if t.expires_at>now() then
 if t.warned_expiry is distinct from t.expires_at then
 insert into public.notifications(user_id,type,related_id,title,body,href) select p.id,'announcement',t.member,'Test account expires soon','A designated test account expires within 24 hours. Review or extend its lifespan.','/admin/test-mode' from public.profiles p where p.role='admin' and not exists(select 1 from club_ops.test_accounts z where z.member=p.id) on conflict(user_id,type,related_id) do update set title=excluded.title,body=excluded.body,read_at=null,created_at=now();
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
end $$;
revoke all on function club_ops.run_test_expiry() from public,anon,authenticated;
create or replace function public.club_test_history() returns jsonb language plpgsql security definer set search_path='' as $$
begin
 if auth.uid() is null or (auth.jwt()->>'aal') is distinct from 'aal2' or not public.is_admin() then raise exception 'Verified administrator required'; end if;
 return coalesce((select jsonb_agg(to_jsonb(h) order by happened_at desc) from (select * from club_ops.test_cleanup_history order by happened_at desc limit 100) h),'[]'::jsonb);
end $$;
revoke all on function public.club_test_history() from public,anon;
grant execute on function public.club_test_history() to authenticated;
