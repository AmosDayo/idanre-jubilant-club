-- Apply after existing finance, refund, test-mode and independent approval scripts.
-- No backfill: existing receipts remain unallocated.
begin;
create table if not exists club_ops.payment_allocations (
  payment_seq bigint primary key references public.finance_events(seq) on delete cascade,
  obligation_seq bigint not null references public.finance_events(seq) on delete cascade
);
create index if not exists payment_allocations_obligation_idx on club_ops.payment_allocations(obligation_seq);
alter table club_ops.payment_allocations enable row level security;
revoke all on club_ops.payment_allocations from public,anon,authenticated;

-- Each ledger payment line settles one obligation; the bank submission groups lines.
-- Refunds inherit the allocation from their original receipt.
create or replace view club_ops.obligation_balances as
with live as (
 select e.* from public.finance_events e
 where not exists(select 1 from public.finance_events r where r.kind='Reverse' and r.target=e.seq)
), receipts as (
 select p.seq,p.member,p.period,p.amount-coalesce((select sum(r.amount) from live r where r.kind='Refund' and r.target=p.seq),0) as net
 from live p where p.kind='Payment'
), monthly as (
 select member,period,sum(case when kind in ('Dues','Levy','Refund') then amount when kind='Payment' then -amount else 0 end) as remaining
 from live where member is not null and period is not null group by member,period
), legacy as (
 select p.member,p.period,sum(p.net) as unallocated
 from receipts p where not exists(select 1 from club_ops.payment_allocations a where a.payment_seq=p.seq) group by p.member,p.period
)
select c.seq,c.member,c.period,c.kind,c.note,c.amount,
 coalesce((select sum(p.net) from club_ops.payment_allocations a join receipts p on p.seq=a.payment_seq where a.obligation_seq=c.seq),0) as paid,
 coalesce(l.unallocated,0) as legacy_unallocated, m.remaining as month_remaining
from live c join monthly m on m.member=c.member and m.period=c.period
left join legacy l on l.member=c.member and l.period=c.period
where c.kind in ('Dues','Levy');
revoke all on club_ops.obligation_balances from public,anon,authenticated;

create or replace function public.club_payment_obligations(p_member uuid) returns jsonb
language plpgsql stable security definer set search_path='' as $$
begin
 if auth.uid() is null or public.finance_allowed() is not true then raise exception 'Active membership required'; end if;
 if p_member is distinct from auth.uid() and not (
  coalesce(auth.jwt()->>'aal'='aal2',false) and
  (coalesce(public.is_admin(),false) or coalesce(club_ops.permission_key()='finance',false))
 ) then raise exception 'Verified finance officer required'; end if;
 return coalesce((select jsonb_agg(to_jsonb(b)-'member'||jsonb_build_object(
 'available', greatest(0,least(b.amount-b.paid-b.legacy_unallocated,b.month_remaining)))
 order by b.period,b.seq) from club_ops.obligation_balances b where b.member=p_member
 and (exists(select 1 from club_ops.test_accounts t where t.member=p_member)
 or exists(select 1 from club_ops.official_finance_events o where o.seq=b.seq))), '[]'::jsonb);
end $$;
revoke all on function public.club_payment_obligations(uuid) from public,anon;
grant execute on function public.club_payment_obligations(uuid) to authenticated;

-- Validate while holding the same ledger lock as posting and refunds.
create or replace function club_ops.validate_obligation_allocations(p_member uuid,p_allocations jsonb) returns void
language plpgsql set search_path='' as $$
declare a jsonb; b record; n numeric;
begin
 if jsonb_typeof(p_allocations) is distinct from 'array' or jsonb_array_length(p_allocations) not between 1 and 24 then raise exception 'Select 1–24 obligations'; end if;
 if (select count(distinct x->>'obligation_seq') from jsonb_array_elements(p_allocations) x)<>jsonb_array_length(p_allocations) then raise exception 'Obligations must be unique'; end if;
 for a in select * from jsonb_array_elements(p_allocations) loop
  select * into strict b from club_ops.obligation_balances where seq=(a->>'obligation_seq')::bigint and member=p_member;
  n:=(a->>'amount')::numeric;
  if n is null or n<=0 or n<>round(n,2) or (a->>'period')::date is distinct from b.period
   or n>greatest(0,least(b.amount-b.paid-b.legacy_unallocated,b.month_remaining))
  then raise exception 'Allocation exceeds confirmed outstanding obligation'; end if;
 end loop;
 if exists(select 1 from jsonb_array_elements(p_allocations) x join club_ops.obligation_balances ob on ob.seq=(x->>'obligation_seq')::bigint group by ob.period,ob.month_remaining having sum((x->>'amount')::numeric)>ob.month_remaining) then raise exception 'Allocation exceeds monthly outstanding balance'; end if;
end $$;
revoke all on function club_ops.validate_obligation_allocations(uuid,jsonb) from public,anon,authenticated;

create or replace function public.club_payment_submit_obligations(p_member uuid,p_id uuid,p_amount numeric,p_day date,p_reference text,p_allocations jsonb,p_proof text default null) returns uuid
language plpgsql security definer set search_path='' as $$
declare grouped jsonb; result_id uuid; canonical jsonb;
begin
 if auth.uid() is null or public.finance_allowed() is not true then raise exception 'Active membership required'; end if;
 if p_member is distinct from auth.uid() and not (coalesce(auth.jwt()->>'aal'='aal2',false) and (coalesce(public.is_admin(),false) or coalesce(club_ops.permission_key()='finance',false))) then raise exception 'Verified finance officer required'; end if;
 perform 1 from public.finance_control for update;
 perform club_ops.validate_obligation_allocations(p_member,p_allocations);
 select jsonb_agg(jsonb_build_object('period',period,'amount',amount) order by period) into grouped from (
 select x->>'period' as period,sum((x->>'amount')::numeric) as amount from jsonb_array_elements(p_allocations) x group by 1) g;
 select jsonb_agg(jsonb_build_object('period',b.period,'amount',(x->>'amount')::numeric,'obligation_seq',b.seq,'obligation_label',b.kind||': '||b.note) order by b.seq)
 into canonical from jsonb_array_elements(p_allocations) x join club_ops.obligation_balances b on b.seq=(x->>'obligation_seq')::bigint;
 result_id:=public.club_payment_submit_for(p_member,p_id,p_amount,p_day,p_reference,grouped,p_proof);
 update public.club_payment_submissions set allocations=canonical where id=result_id;
 return result_id;
end $$;
revoke all on function public.club_payment_submit_obligations(uuid,uuid,numeric,date,text,jsonb,text) from public,anon;
grant execute on function public.club_payment_submit_obligations(uuid,uuid,numeric,date,text,jsonb,text) to authenticated;

-- Prevent reversing an obligation with a live, nonzero allocated payment.
create or replace function club_ops.guard_allocated_charge_reversal() returns trigger language plpgsql set search_path='' as $$
begin
 if new.kind='Reverse' and exists(select 1 from club_ops.obligation_balances b where b.seq=new.target and b.paid>0) then
 raise exception 'Reverse or refund allocated payments before reversing this obligation'; end if;
 return new;
end $$;
revoke all on function club_ops.guard_allocated_charge_reversal() from public,anon,authenticated;
drop trigger if exists guard_allocated_charge_reversal on public.finance_events;
create trigger guard_allocated_charge_reversal before insert on public.finance_events for each row execute function club_ops.guard_allocated_charge_reversal();

CREATE OR REPLACE FUNCTION public.club_payment_decide(p_id uuid, p_action text, p_reason text, p_existing bigint DEFAULT NULL::bigint)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare s public.club_payment_submissions%rowtype; a jsonb; entries jsonb:='[]'; token uuid:=gen_random_uuid(); actor uuid:=auth.uid(); reason text:=trim(p_reason); e public.finance_events%rowtype; targeted boolean; line_no integer:=0;
begin
 perform 1 from public.finance_control for update;
 if actor is null or public.club_payment_can_review() is not true or (club_ops.permission_key()<>'finance' and not (public.is_admin() and (auth.jwt()->>'aal')='aal2')) then raise exception 'Verified Financial Secretary required';end if;
 select * into strict s from public.club_payment_submissions where id=p_id for update;
 if s.status<>'Pending' then raise exception 'Submission already reviewed';end if;
 if s.member=actor or s.submitted_by=actor then raise exception 'Own submission cannot be reviewed';end if;
 if p_action not in ('Approved','Rejected','Already recorded') or coalesce(length(reason),0) not between 3 and 300 then raise exception 'Enter verification reason';end if;
 targeted:=exists(select 1 from jsonb_array_elements(s.allocations) x where x ? 'obligation_seq');
 if p_action='Approved' then
  if targeted then perform club_ops.validate_obligation_allocations(s.member,s.allocations); end if;
  if exists(select 1 from public.finance_events f where f.kind='Payment' and f.member=s.member and f.day=s.paid_on and not exists(select 1 from public.finance_events r where r.kind='Reverse' and r.target=f.seq)) then raise exception 'Existing payment on this date: reconcile before approving or link an existing entry';end if;
  for a in select * from jsonb_array_elements(s.allocations) loop entries:=entries||jsonb_build_array(jsonb_build_object('kind','Payment','member',s.member,'day',s.paid_on,'period',a->>'period','amount',a->>'amount','note','Verified payment submission '||s.id::text));end loop;
  perform public.finance_post(entries,token);
  if targeted then
   for a in select * from jsonb_array_elements(s.allocations) loop
    line_no:=line_no+1;
    insert into club_ops.payment_allocations(payment_seq,obligation_seq)
    select seq,(a->>'obligation_seq')::bigint from public.finance_events where request_id=token and line=line_no and kind='Payment';
    if not found then raise exception 'Missing posted allocation receipt'; end if;
   end loop;
  end if;
 elsif p_action='Already recorded' then
  if targeted then raise exception 'Targeted submissions must be approved against their own allocations or rejected'; end if;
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

commit;
