CREATE OR REPLACE FUNCTION public.accountability(report_year integer DEFAULT NULL::integer)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
 if public.finance_allowed() is not true then raise exception 'Active membership required';end if;
 return (
 with roster as (select id,full_name,membership_number,membership_status,join_date from public.profiles),
 live as (select e.* from public.finance_events e where e.kind in ('Dues','Levy','Payment','Refund') and not exists(select from public.finance_events r where r.kind='Reverse' and r.target=e.seq)
 and (report_year is null or extract(year from e.period)=report_year)),
 events as (select id,title,(event_date at time zone 'Africa/Lagos')::date as day from public.events where cancelled_at is null and event_date<=now() and (report_year is null or extract(year from event_date at time zone 'Africa/Lagos')=report_year)),
 totals as (select member,sum(amount) filter(where kind in ('Dues','Levy')) due,sum(case when kind='Payment' then amount when kind='Refund' then -amount else 0 end) paid from live group by member)
 select jsonb_build_object('admin',public.is_admin(),'events',coalesce((select jsonb_agg(e order by day desc) from events e),'[]'),
 'members',coalesce((select jsonb_agg(jsonb_build_object(
 'id',p.id,'name',p.full_name,'number',p.membership_number,'status',p.membership_status,'joined',p.join_date,
 'office',case when p.id=(select secretary from public.finance_control) then 'Financial Secretary' else (select office from club_ops.officers where person=p.id) end,
 'due',coalesce(t.due,0),'paid',coalesce(t.paid,0),
 'archive',coalesce((select sum(c.amount) from public.contributions c where c.user_id=p.id and c.status='Paid' and (report_year is null or extract(year from coalesce(c.date,c.created_at::date))=report_year)
 and not exists(select from club_ops.legacy l join public.finance_events f on f.request_id=l.ref and f.kind='Payment' where l.id=c.id)),0),
 'attended',coalesce((select jsonb_agg(distinct e.id) from events e join public.event_attendance a on a.event_id=e.id where a.member_id=p.id and (p.join_date is null or e.day>=p.join_date)),'[]'),
 'records',coalesce((select jsonb_agg(jsonb_build_object('category',d.category,'title',d.title,'day',d.day) order by d.day desc) from club_ops.distinctions d where d.member=p.id and (report_year is null or extract(year from d.day)=report_year)),'[]'),
 'projects',(select count(*) from public.member_progress m where m.member_id=p.id and m.entry_type='project' and (report_year is null or extract(year from m.occurred_on)=report_year))
 ) order by p.full_name) from roster p left join totals t on t.member=p.id),'[]')));
end $function$
;
CREATE OR REPLACE FUNCTION club_ops.alert_payment()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
 if new.member is not null and new.kind in ('Payment','Dues','Levy','Refund') then
 insert into public.notifications(user_id,type,related_id,title,body,href)
 values(new.member,'announcement',gen_random_uuid(),'Financial statement updated',new.kind||' recorded · IJC-'||new.seq,'/dashboard/ledger');
 end if;
 return new;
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
 and m.role='member' and m.membership_status in ('Active','Dues Paid') and m.join_date<=p
 and not exists(select from public.finance_events e where e.kind='Dues' and e.member=m.id and e.period=p);
 get diagnostics n=row_count;
 if n>0 then update public.finance_control set revision=revision+1 where singleton is true; end if;
 -- Monthly statement reminders and upcoming maturities, delivered once per period.
 with live as (select * from public.finance_events e where not exists(select from public.finance_events r where r.kind='Reverse' and r.target=e.seq)),
 outstanding as (select member from live where period<p and kind in ('Dues','Levy','Payment','Refund') group by member having sum(case when kind='Payment' then -amount else amount end)>0)
 insert into public.notifications(user_id,type,related_id,title,body,href)
 select m.id,'announcement',md5('balance-'||p::text)::uuid,'Outstanding balance','Review your previous billing months in your statement.','/dashboard/ledger'
 from outstanding o join public.profiles m on m.id=o.member where m.membership_status in ('Active','Dues Paid') on conflict do nothing;
 with live as (select * from public.finance_events e where not exists(select from public.finance_events r where r.kind='Reverse' and r.target=e.seq))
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
 with live as(select e.* from public.finance_events e where e.kind in ('Dues','Levy','Payment','Refund') and e.period<=p and e.day<=d and not exists(select 1 from public.finance_events r where r.kind='Reverse' and r.target=e.seq)),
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
CREATE OR REPLACE FUNCTION club_ops.finance_post(items jsonb, token uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
 c public.finance_control%rowtype; old public.finance_events%rowtype;
 j jsonb; k text; m uuid; who text; label text; d date; p date; a numeric; r numeric; mat date;
 t bigint; n int:=0; author_name text; today date:=(now() at time zone 'Africa/Lagos')::date;
begin
 select * into strict c from public.finance_control for update;
 if not public.finance_allowed() or (auth.jwt()->>'aal') is distinct from 'aal2' then raise exception 'Verify your account first'; end if;
 if jsonb_typeof(items) is distinct from 'array' or jsonb_array_length(items) not between 1 and 500 then raise exception 'Submit 1–500 entries'; end if;
 select full_name into author_name from public.profiles where id=auth.uid();
 for j in select * from jsonb_array_elements(items) loop
 n:=n+1;
 k:=j->>'kind'; label:=trim(j->>'note'); m:=nullif(j->>'member','')::uuid;
 d:=(j->>'day')::date; p:=nullif(j->>'period','')::date; a:=coalesce(nullif(j->>'amount','')::numeric,0);
 t:=nullif(j->>'target','')::bigint; r:=nullif(j->>'rate','')::numeric; mat:=nullif(j->>'maturity','')::date;
 if (p is not null and (not isfinite(p) or p < date '1900-01-01' or p > date '9999-12-31')) or d < date '1900-01-01' or k is null or k not in ('Assign','Close','Reconcile','Opening','Dues','Levy','Payment','Income','Expense','Investment','Redemption','Interest','Reverse')
 or coalesce(length(label),0) not between 2 and 180 or d is null or not isfinite(d) or d>today or a<>round(a,2) or a not between 0 and 9999999999.99 then raise exception 'Invalid entry at row %',n; end if;
 if k='Assign' then
   if not public.is_admin() or jsonb_array_length(items)<>1 then raise exception 'Verified admin required'; end if;
   d:=today; a:=0; update public.finance_control set secretary=m where singleton is true;
 elsif (c.secretary is distinct from auth.uid() and not (public.is_admin() and (auth.jwt()->>'aal')='aal2')) or not exists(select 1 from public.profiles where id=auth.uid() and membership_status in ('Active','Dues Paid')) then raise exception 'Secretary required';
 elsif k='Close' then
   if d<=c.closed or jsonb_array_length(items)<>1 then raise exception 'Choose a later closing date'; end if;
   a:=0; update public.finance_control set closed=d where singleton is true;
 elsif k='Reverse' then
   select * into strict old from public.finance_events where seq=t;
   if old.kind in ('Assign','Close','Reverse','Refund') or old.day<=c.closed or exists(select 1 from public.finance_events f where f.kind='Refund' and f.target=old.seq) then raise exception 'Cannot reverse this entry'; end if;
   d:=old.day; a:=0;
 elsif d<=c.closed or (a=0 and k<>'Reconcile') then raise exception 'Period closed or amount missing';
 end if;
 if k not in ('Assign','Dues','Levy','Payment') then m:=null; end if;
 who:=null;
 if m is not null then
   select full_name||' · '||coalesce(membership_number,left(id::text,8)) into strict who from public.profiles where id=m and membership_status in ('Active','Dues Paid') ;
 end if;
 if k in ('Dues','Levy','Payment') then
   if m is null or p is null or not isfinite(p) then raise exception 'Select member and billing month'; end if;
   p:=date_trunc('month',p)::date;
 else p:=null; end if;
 if k='Investment' then
   if r is null or r not between 0 and 1000 or mat is null or not isfinite(mat) or mat>date '9999-12-31' or mat<=d then raise exception 'Check annual rate and maturity'; end if;
 else r:=null; mat:=null; end if;
 if k in ('Redemption','Interest') then
   if not exists(select from public.finance_events where seq=t and kind='Investment' and day<=d) then raise exception 'Select an earlier investment'; end if;
 elsif k<>'Reverse' then t:=null; end if;
 insert into public.finance_events(actor,author,kind,member,person,note,amount,day,period,rate,maturity,target,request_id,line)
 values(auth.uid(),author_name,k,m,who,label,a,d,p,r,mat,t,token,n);
 end loop;
 if exists(with live as (select * from public.finance_events e where not exists(select from public.finance_events x where x.kind='Reverse' and x.target=e.seq))
 select 1 from live where kind in ('Dues','Levy','Payment') group by member,period having sum(case when kind='Payment' then -amount else amount end)<0
 union all select 1 from live l left join live i on i.seq=l.target where l.kind in ('Redemption','Interest') group by l.target,i.amount having i.amount is null or sum(case when l.kind='Redemption' then l.amount else 0 end)>i.amount
 union all select 1 from live where kind='Opening' having count(*)>1)
 then raise exception 'Check for overpayment, duplicate opening balance or invalid investment balance'; end if;
 update public.finance_control set revision=revision+1 where singleton is true;
end $function$
;
CREATE OR REPLACE FUNCTION public.publish_totals(show_totals boolean)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
 if not public.finance_allowed() or (not (public.is_admin() and (auth.jwt()->>'aal')='aal2') and not exists(select from public.finance_control where secretary=auth.uid() and auth.jwt()->>'aal'='aal2' for update)) then raise exception 'Verified Financial Secretary required'; end if;
 delete from club_ops.finance_publication;
 if show_totals then
 insert into club_ops.finance_publication select true,jsonb_build_object('published',now(),
 'cash',sum(case when kind in ('Opening','Payment','Income','Redemption','Interest') then amount when kind in ('Expense','Investment','Refund') then -amount else 0 end),
 'invested',sum(case when kind='Investment' then amount when kind='Redemption' then -amount else 0 end),
 'outstanding',sum(case when kind in ('Dues','Levy') then amount when kind='Payment' then -amount when kind='Refund' then amount else 0 end))
 from public.finance_events e where kind not in ('Close','Reverse','Assign') and not exists(select from public.finance_events r where r.kind='Reverse' and r.target=e.seq) having count(*)>0;
 if not found then raise exception 'Empty ledger'; end if;
 end if;
end $function$
;

create table if not exists club_ops.refunds (
 id uuid primary key default gen_random_uuid(), receipt bigint not null references public.finance_events(seq),
 amount numeric(12,2) not null check(amount>0), reason text not null, requester uuid not null,
 requested_at timestamptz not null default now(), reviewer uuid, reviewed_at timestamptz,
 status text not null default 'Pending' check(status in ('Pending','Approved','Rejected','Completed')),
 bank_reference text, refund_day date, posted_by uuid, posted_at timestamptz, ledger_seq bigint references public.finance_events(seq)
);
alter table club_ops.refunds enable row level security;
revoke all on club_ops.refunds from public, anon, authenticated;
create unique index if not exists club_refunds_bank_ref on club_ops.refunds(lower(bank_reference)) where bank_reference is not null;
create or replace function public.club_refunds(op text, payload jsonb default '{}'::jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare u uuid:=auth.uid(); x club_ops.refunds%rowtype; p public.finance_events%rowtype; c public.finance_control%rowtype; amt numeric; d date; ref text; reason text; used numeric; ledgerid bigint; nm text; rid uuid; 
begin
 if u is null or (auth.jwt()->>'aal') is distinct from 'aal2' or not public.finance_allowed() or not (public.is_admin() or club_ops.permission_key()='finance') then raise exception 'Verified administrator or Financial Secretary required'; end if;
 if op='list' then return coalesce((select jsonb_agg(to_jsonb(r)||jsonb_build_object('member',f.person,'payment_amount',f.amount,'payment_day',f.day,'requester_name',a.full_name,'reviewer_name',b.full_name,'posted_by_name',z.full_name) order by r.requested_at desc) from club_ops.refunds r join public.finance_events f on f.seq=r.receipt left join public.profiles a on a.id=r.requester left join public.profiles b on b.id=r.reviewer left join public.profiles z on z.id=r.posted_by),'[]'::jsonb); end if;
 select * into strict c from public.finance_control for update;
 if op='request' then
   select * into strict p from public.finance_events where seq=(payload->>'receipt')::bigint and kind='Payment';
   if p.member=u then raise exception 'Cannot initiate own refund'; end if;
   if exists(select 1 from public.finance_events where kind='Reverse' and target=p.seq) then raise exception 'Payment already reversed'; end if;
   amt:=(payload->>'amount')::numeric; reason:=trim(payload->>'reason');
   select coalesce(sum(amount),0) into used from club_ops.refunds where receipt=p.seq and status in ('Pending','Approved','Completed');
   if amt is null or amt<=0 or amt<>round(amt,2) or amt>p.amount-used or coalesce(length(reason),0) not between 3 and 160 then raise exception 'Invalid refund amount or reason'; end if;
   insert into club_ops.refunds(receipt,amount,reason,requester) values(p.seq,amt,reason,u) returning id into rid;
 elsif op in ('approve','reject','complete') then
   select * into strict x from club_ops.refunds where id=(payload->>'id')::uuid for update; rid:=x.id;
   select * into strict p from public.finance_events where seq=x.receipt and kind='Payment';
   if p.member=u then raise exception 'Cannot process own refund'; end if;
   if op in ('approve','reject') then
     if x.status<>'Pending' or x.requester=u then raise exception 'Independent reviewer required'; end if;
     if op='approve' and exists(select 1 from public.finance_events where kind='Reverse' and target=p.seq) then raise exception 'Payment already reversed'; end if;
     update club_ops.refunds set status=case when op='approve' then 'Approved' else 'Rejected' end, reviewer=u,reviewed_at=now() where id=x.id;
   else
     if x.status<>'Approved' or x.reviewer=x.requester then raise exception 'Independent approval required'; end if;
     d:=(payload->>'day')::date; ref:=trim(payload->>'reference');
     if d is null or not isfinite(d) or d<p.day or d>(now() at time zone 'Africa/Lagos')::date or d<=c.closed or coalesce(length(ref),0) not between 3 and 100 then raise exception 'Invalid refund date or bank reference'; end if;
     if exists(select 1 from public.finance_events where kind='Reverse' and target=p.seq) then raise exception 'Payment already reversed'; end if;
     select coalesce(sum(amount),0) into used from public.finance_events where kind='Refund' and target=p.seq;
     if used+x.amount>p.amount then raise exception 'Refund exceeds original payment'; end if;
     select full_name into strict nm from public.profiles where id=u;
     insert into public.finance_events(actor,author,kind,member,person,note,amount,day,period,target,request_id,line)
       values(u,nm,'Refund',p.member,p.person,'Refund for receipt IJC-'||p.seq,x.amount,d,p.period,p.seq,x.id,1) returning seq into ledgerid;
     update club_ops.refunds set status='Completed',bank_reference=ref,refund_day=d,posted_by=u,posted_at=now(),ledger_seq=ledgerid where id=x.id;
   end if;
 else raise exception 'Unknown refund operation'; end if;
 insert into club_ops.history(actor,action,subject) values(u,'Refund '||op,rid::text);
 update public.finance_control set revision=revision+1 where singleton;
 return jsonb_build_object('id',rid);
end $$;
revoke all on function public.club_refunds(text,jsonb) from public,anon;
grant execute on function public.club_refunds(text,jsonb) to authenticated;
