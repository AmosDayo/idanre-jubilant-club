-- Transactional member notifications. No historical backfill.
create or replace function club_ops.notify_finance_event() returns trigger language plpgsql security definer set search_path='' as $$
declare e public.finance_events%rowtype; recipient uuid; label text; amount numeric; message text;
begin
 e:=new;
 if new.kind='Reverse' then select * into e from public.finance_events where seq=new.target; end if;
 recipient:=e.member;
 if recipient is null or new.kind not in ('Dues','Levy','Payment','Refund','Reverse') then return new; end if;
 label:=case new.kind when 'Dues' then 'New dues charged' when 'Levy' then 'New levy charged' when 'Payment' then 'Payment recorded' when 'Refund' then 'Refund completed' else 'Financial transaction reversed' end;
 amount:=e.amount;
 message:='₦'||to_char(amount,'FM999,999,999,999,990.00')||case new.kind when 'Dues' then ' has been charged as dues.' when 'Levy' then ' has been charged as a levy.' when 'Payment' then ' has been posted to your statement.' when 'Refund' then ' has been recorded as a refund.' else ' from the original transaction has been reversed.' end||case when e.period is not null then ' Billing period: '||to_char(e.period,'Mon YYYY')||'.' else '' end||' Ledger reference: IJC-'||new.seq||'.';
 insert into public.notifications(user_id,type,related_id,title,body,href) values(recipient,'announcement',md5('finance-ledger-'||new.seq::text)::uuid,label,message,'/dashboard/ledger') on conflict do nothing;
 return new;
end $$;
revoke all on function club_ops.notify_finance_event() from public,anon,authenticated;
drop trigger if exists notify_finance_event on public.finance_events;
create trigger notify_finance_event after insert on public.finance_events for each row execute function club_ops.notify_finance_event();
alter table public.club_payment_submissions add column if not exists submitted_by uuid;
-- Legacy submissions were made by their member.
update public.club_payment_submissions set submitted_by=member where submitted_by is null;

CREATE OR REPLACE FUNCTION public.club_payment_submit_for(p_member uuid, p_id uuid, p_amount numeric, p_day date, p_reference text, p_allocations jsonb, p_proof text DEFAULT NULL::text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare actor uuid:=auth.uid(); ref text:=lower(trim(p_reference)); a jsonb; total numeric:=0; m date; n numeric;
begin
 if actor is null or not exists(select 1 from public.profiles where id=actor and (role='member' or (role='admin' and (auth.jwt()->>'aal')='aal2')) and membership_status in ('Active','Dues Paid')) then raise exception 'Active membership required';end if;
 if p_member is distinct from actor and ((auth.jwt()->>'aal') is distinct from 'aal2' or not (public.is_admin() or exists(select 1 from public.finance_control where secretary=actor))) then raise exception 'Verified finance officer required'; end if;
 if not exists(select 1 from public.profiles where id=p_member and membership_status in ('Active','Dues Paid')) then raise exception 'Active beneficiary required'; end if;
 if p_id is null or p_amount is null or p_amount<=0 or p_amount>9999999999.99 or p_amount<>round(p_amount,2) or p_day is null or not isfinite(p_day) or p_day<date '1900-01-01' or p_day>(now() at time zone 'Africa/Lagos')::date or coalesce(length(ref),0) not between 3 and 100 or jsonb_typeof(p_allocations) is distinct from 'array' or jsonb_array_length(p_allocations) not between 1 and 24 then raise exception 'Check payment details';end if;
 if p_proof is not null and (p_proof not like actor::text||'/'||p_id::text||'.%' or not exists(select 1 from storage.objects where bucket_id='payment-proofs' and name=p_proof)) then raise exception 'Proof unavailable';end if;
 for a in select * from jsonb_array_elements(p_allocations) loop
  m:=(a->>'period')::date;n:=(a->>'amount')::numeric;
  if m is null or not isfinite(m) or m<>date_trunc('month',m)::date or m<date '1900-01-01' or m>date_trunc('month',now() at time zone 'Africa/Lagos')::date or n is null or n<=0 or n<>round(n,2) then raise exception 'Check billing allocations';end if;total:=total+n;
 end loop;
 if total<>p_amount or (select count(distinct x->>'period') from jsonb_array_elements(p_allocations) x)<>jsonb_array_length(p_allocations) then raise exception 'Allocations must equal payment and months must be unique';end if;
 insert into public.club_payment_submissions(id,member,amount,paid_on,reference,allocations,proof_path,submitted_by) values(p_id,p_member,p_amount,p_day,ref,p_allocations,p_proof,actor);
 insert into public.notifications(user_id,type,related_id,title,body,href)
 select p.id,'announcement',p_id,'Payment awaiting verification','A payment notice awaits independent review.','/dashboard/payments' from public.profiles p cross join public.finance_control c
 where c.singleton and p.id<>actor and p.id<>p_member and (p.role='admin' or p.id=c.secretary) and p.membership_status in ('Active','Dues Paid')
 and exists(select 1 from club_ops.test_accounts t where t.member=p.id)=exists(select 1 from club_ops.test_accounts t where t.member=p_member) on conflict do nothing;
 if p_member<>actor then insert into public.notifications(user_id,type,related_id,title,body,href) values(p_member,'announcement',p_id,'Payment submitted on your behalf','A payment of ₦'||to_char(p_amount,'FM999,999,999,999,990.00')||' awaits independent approval.','/dashboard/payments') on conflict do nothing; end if;
 return p_id;
end $function$
;
create or replace function public.club_payment_submit(p_id uuid,p_amount numeric,p_day date,p_reference text,p_allocations jsonb,p_proof text default null) returns uuid language sql security invoker set search_path='' as $$ select public.club_payment_submit_for(auth.uid(),p_id,p_amount,p_day,p_reference,p_allocations,p_proof) $$;
revoke all on function public.club_payment_submit_for(uuid,uuid,numeric,date,text,jsonb,text) from public,anon;
grant execute on function public.club_payment_submit_for(uuid,uuid,numeric,date,text,jsonb,text) to authenticated;
CREATE OR REPLACE FUNCTION public.club_payment_decide(p_id uuid, p_action text, p_reason text, p_existing bigint DEFAULT NULL::bigint)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare s public.club_payment_submissions%rowtype; a jsonb; entries jsonb:='[]'; token uuid:=gen_random_uuid(); actor uuid:=auth.uid(); reason text:=trim(p_reason); e public.finance_events%rowtype;
begin
 perform 1 from public.finance_control for update;
 if actor is null or public.club_payment_can_review() is not true or (club_ops.permission_key()<>'finance' and not (public.is_admin() and (auth.jwt()->>'aal')='aal2')) then raise exception 'Verified Financial Secretary required';end if;
 select * into strict s from public.club_payment_submissions where id=p_id for update;
 if s.status<>'Pending' then raise exception 'Submission already reviewed';end if;
 if s.member=actor or s.submitted_by=actor then raise exception 'Own submission cannot be reviewed';end if;
 if p_action not in ('Approved','Rejected','Already recorded') or coalesce(length(reason),0) not between 3 and 300 then raise exception 'Enter verification reason';end if;
 if p_action='Approved' then
  if exists(select 1 from public.finance_events f where f.kind='Payment' and f.member=s.member and f.day=s.paid_on and not exists(select 1 from public.finance_events r where r.kind='Reverse' and r.target=f.seq)) then raise exception 'Existing payment on this date: reconcile before approving or link an existing entry';end if;
  for a in select * from jsonb_array_elements(s.allocations) loop entries:=entries||jsonb_build_array(jsonb_build_object('kind','Payment','member',s.member,'day',s.paid_on,'period',a->>'period','amount',a->>'amount','note','Verified payment submission '||s.id::text));end loop;
  perform public.finance_post(entries,token);
 elsif p_action='Already recorded' then
  select * into strict e from public.finance_events where seq=p_existing and kind='Payment' and member=s.member and day=s.paid_on and amount=s.amount and not exists(select 1 from public.finance_events r where r.kind='Reverse' and r.target=p_existing);
  if jsonb_array_length(s.allocations)<>1 or e.period is distinct from (s.allocations->0->>'period')::date then raise exception 'Existing payment does not match allocation';end if;
  token:=e.request_id;
 else token:=null;
 end if;
 update public.club_payment_submissions set status=p_action,reviewed_at=now(),reviewer=actor,decision=reason,ledger_token=token where id=p_id;
 insert into club_ops.history(actor,action,subject) values(actor,'Payment submission '||p_action,p_id::text);
 insert into public.notifications(user_id,type,related_id,title,body,href) values(s.member,'announcement',md5('payment-decision-'||p_id::text)::uuid,'Payment submission reviewed','Your payment submission is '||lower(p_action)||'. Decision: '||reason||'. Open your payment submissions to see the details.','/dashboard/payments') on conflict do nothing;
end $function$
;
CREATE OR REPLACE FUNCTION public.club_daily()
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare d date:=(now() at time zone 'Africa/Lagos')::date; p date:=date_trunc('month',d)::date; n integer; batch uuid:=gen_random_uuid();
begin
 perform from public.finance_control for update;
 insert into public.finance_events(actor,author,kind,member,person,note,amount,day,period,request_id,line)
 select b.owner_id,'Scheduled dues','Dues',m.id,m.full_name||' · '||coalesce(m.membership_number,left(m.id::text,8)),
 'Monthly dues '||to_char(p,'YYYY-MM'),b.amount,p,p,batch,row_number() over()::integer
 from club_ops.billing b join public.finance_control c on c.secretary=b.owner_id
 join public.profiles officer on officer.id=b.owner_id and officer.role='member' and officer.membership_status in ('Active','Dues Paid')
 cross join public.profiles m where b.amount>0 and b.begins<=p and (c.closed is null or c.closed<p)
 and not exists(select 1 from club_ops.test_accounts t where t.member=m.id) and m.role='member' and m.membership_status in ('Active','Dues Paid') and m.join_date<=p
 and not exists(select from public.finance_events e where e.kind='Dues' and e.member=m.id and e.period=p);
 get diagnostics n=row_count;
 if n>0 then update public.finance_control set revision=revision+1 where singleton is true; end if;
 -- Monthly statement reminders and upcoming maturities, delivered once per period.
 with live as (select * from club_ops.official_finance_events e where not exists(select from club_ops.official_finance_events r where r.kind='Reverse' and r.target=e.seq)),
 outstanding as (select member from live where period<p and kind in ('Dues','Levy','Payment','Refund') group by member having sum(case when kind='Payment' then -amount else amount end)>0)
 insert into public.notifications(user_id,type,related_id,title,body,href)
 select m.id,'announcement',md5('balance-'||p::text)::uuid,'Outstanding balance','Review your previous billing months in your statement.','/dashboard/ledger'
 from outstanding o join public.profiles m on m.id=o.member where m.membership_status in ('Active','Dues Paid') on conflict do nothing;
 with live as (select * from club_ops.official_finance_events e where not exists(select from club_ops.official_finance_events r where r.kind='Reverse' and r.target=e.seq))
 insert into public.notifications(user_id,type,related_id,title,body,href)
 select c.secretary,'announcement',md5('maturity-'||i.seq::text)::uuid,'Investment maturity','Review investment IJC-'||i.seq||' maturing on '||i.maturity,'/dashboard/finance'
 from live i cross join public.finance_control c join public.profiles o on o.id=c.secretary
 where i.kind='Investment' and i.maturity between d and d+14 and o.membership_status in ('Active','Dues Paid')
 and i.amount>coalesce((select sum(amount) from live r where r.kind='Redemption' and r.target=i.seq),0) on conflict do nothing;
 return n;
end $function$
;
CREATE OR REPLACE FUNCTION public.club_personal_notices()
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare d date:=(now() at time zone 'Africa/Lagos')::date; p date:=date_trunc('month',d)::date; w date:=date_trunc('week',d)::date; n integer:=0; added integer; pref public.club_notice_preferences%rowtype;
begin
 select * into pref from public.club_notice_preferences where id;
 if pref.dues_reminders then
 with live as(select e.* from club_ops.official_finance_events e where e.kind in ('Dues','Levy','Payment','Refund') and e.period<=p and e.day<=d and not exists(select 1 from club_ops.official_finance_events r where r.kind='Reverse' and r.target=e.seq)),
 balances as(select member,sum(case when kind='Payment' then -amount else amount end) as balance from live group by member having sum(case when kind='Payment' then -amount else amount end)>0)
 insert into public.notifications(user_id,type,related_id,title,body,href)
 select m.id,'announcement',md5('personal-balance-'||w::text)::uuid,'Membership payment reminder','Your recorded outstanding membership balance is ₦'||to_char(b.balance,'FM999,999,999,999,990.00')||' as of '||to_char(d,'DD Mon YYYY')||'. Please review your statement for the latest position.','/dashboard/ledger'
 from balances b join public.profiles m on m.id=b.member where m.membership_status in ('Active','Dues Paid') on conflict do nothing;
 get diagnostics added=row_count;n:=n+added;
 end if;
 if pref.action_reminders then
 insert into public.notifications(user_id,type,related_id,title,body,href)
 select a.user_id,'announcement',md5('action-'||a.id::text||'-'||w::text)::uuid,'Action item reminder','You have an assigned action due on '||to_char(a.due_date,'DD Mon YYYY')||'. Review your dashboard for details.','/dashboard'
 from public.pending_actions a join public.profiles m on m.id=a.user_id where a.due_date<=d and lower(a.status) in ('open','pending','in progress','in_progress') and m.membership_status in ('Active','Dues Paid') on conflict do nothing;
 get diagnostics added=row_count;n:=n+added;
 end if;
 if pref.weekly_briefings then
 insert into public.notifications(user_id,type,related_id,title,body,href)
 select m.id,'announcement',md5('review-brief-'||w::text)::uuid,'Membership review briefing',(select count(*) from public.profiles where membership_status='Pending')::text||' membership applications await review. Open the applications register to see the current position.','/admin/applications'
 from public.profiles m where m.role='admin' and exists(select 1 from public.profiles where membership_status='Pending') on conflict do nothing;
 get diagnostics added=row_count;n:=n+added;
 end if;
 return n;
end $function$
;
