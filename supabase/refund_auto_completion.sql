CREATE OR REPLACE FUNCTION public.club_refunds(op text, payload jsonb DEFAULT '{}'::jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare u uuid:=auth.uid(); x club_ops.refunds%rowtype; p public.finance_events%rowtype; c public.finance_control%rowtype; amt numeric; d date; ref text; reason text; used numeric; ledgerid bigint; nm text; rid uuid; beneficiary_admin boolean; actor_admin boolean:=public.is_admin(); 
begin
 if u is null or (auth.jwt()->>'aal') is distinct from 'aal2' or not public.finance_allowed() or not (public.is_admin() or club_ops.permission_key()='finance') then raise exception 'Verified administrator or Financial Secretary required'; end if;
 if op='payments' then return coalesce((select jsonb_agg(jsonb_build_object('receipt',f.seq,'member',f.member,'person',coalesce(f.person,f.note),'kind',f.kind,'day',f.day,'amount',f.amount,'administrator',case when f.member is null then false else coalesce(b.role='admin',true) end) order by f.day desc,f.seq desc) from public.finance_events f left join public.profiles b on b.id=f.member where f.kind in ('Payment','Income') and not exists(select 1 from public.finance_events z where z.kind='Reverse' and z.target=f.seq)),'[]'::jsonb); end if;
 if op='list' then return coalesce((select jsonb_agg(to_jsonb(r)||jsonb_build_object('member',coalesce(f.person,f.note),'payment_kind',f.kind,'beneficiary',f.member,'administrator',case when f.member is null then false else coalesce(beneficiary.role='admin',true) end,'payment_amount',f.amount,'payment_day',f.day,'requester_name',a.full_name,'reviewer_name',b.full_name,'posted_by_name',z.full_name) order by r.requested_at desc) from club_ops.refunds r join public.finance_events f on f.seq=r.receipt left join public.profiles beneficiary on beneficiary.id=f.member left join public.profiles a on a.id=r.requester left join public.profiles b on b.id=r.reviewer left join public.profiles z on z.id=r.posted_by),'[]'::jsonb); end if;
 select * into strict c from public.finance_control for update;
 if op in ('request','request_approve') then
   select * into strict p from public.finance_events where seq=(payload->>'receipt')::bigint and kind in ('Payment','Income');
   select case when p.member is null then false else coalesce((select role='admin' from public.profiles where id=p.member),true) end into beneficiary_admin;
   if beneficiary_admin and not actor_admin then raise exception 'Administrator required for administrator refunds'; end if;
   if p.member=u and not actor_admin then raise exception 'Cannot initiate own refund'; end if;
   if op='request_approve' and (beneficiary_admin or not actor_admin or p.member=u) then raise exception 'Immediate approval allowed only for administrator-initiated member refunds'; end if;
   if exists(select 1 from public.finance_events where kind='Reverse' and target=p.seq) then raise exception 'Payment already reversed'; end if;
   amt:=(payload->>'amount')::numeric; reason:=trim(payload->>'reason');
   select coalesce(sum(amount),0) into used from club_ops.refunds where receipt=p.seq and status in ('Pending','Approved','Completed');
   if length(coalesce(payload->>'reference',''))>100 or amt is null or amt<=0 or amt<>round(amt,2) or amt>p.amount-used or coalesce(length(reason),0) not between 3 and 160 then raise exception 'Invalid refund amount or reason'; end if;
   insert into club_ops.refunds(receipt,amount,reason,requester,bank_reference) values(p.seq,amt,reason,u,nullif(trim(payload->>'reference'),'')) returning id into rid;
   if op='request_approve' then
     update club_ops.refunds set status='Approved',reviewer=u,reviewed_at=now() where id=rid;
     insert into club_ops.history(actor,action,subject) values(u,'Refund request',rid::text),(u,'Refund approve',rid::text);
   end if;
 elsif op in ('approve','reject','complete') then
   select * into strict x from club_ops.refunds where id=(payload->>'id')::uuid for update; rid:=x.id;
   select * into strict p from public.finance_events where seq=x.receipt and kind in ('Payment','Income');
   select case when p.member is null then false else coalesce((select role='admin' from public.profiles where id=p.member),true) end into beneficiary_admin;
   if p.member=u then raise exception 'Cannot process own refund'; end if;
   if beneficiary_admin and not actor_admin then raise exception 'Independent administrator required'; end if;
   if op in ('approve','reject') then
     if x.status<>'Pending' or (x.requester=u and (beneficiary_admin or not actor_admin)) then raise exception 'Independent reviewer required'; end if;
     if op='approve' and exists(select 1 from public.finance_events where kind='Reverse' and target=p.seq) then raise exception 'Payment already reversed'; end if;
     update club_ops.refunds set status=case when op='approve' then 'Approved' else 'Rejected' end, reviewer=u,reviewed_at=now() where id=x.id;
   else
     if x.status<>'Approved' or x.reviewer is null or x.reviewer=p.member or (beneficiary_admin and (x.reviewer=x.requester or not exists(select 1 from public.profiles where id=x.reviewer and role='admin'))) then raise exception 'Valid approval required'; end if;

   end if;
 else raise exception 'Unknown refund operation'; end if;
 if op in ('approve','request_approve','complete') then
   select * into strict x from club_ops.refunds where id=rid for update;
     d:=(now() at time zone 'Africa/Lagos')::date; ref:=coalesce(nullif(trim(payload->>'reference'),''),x.bank_reference);
     if d is null or not isfinite(d) or d<p.day or d>(now() at time zone 'Africa/Lagos')::date or d<=c.closed or (ref is not null and length(ref)>100) then raise exception 'Invalid refund date or bank reference'; end if;
     if exists(select 1 from public.finance_events where kind='Reverse' and target=p.seq) then raise exception 'Payment already reversed'; end if;
     select coalesce(sum(amount),0) into used from public.finance_events where kind='Refund' and target=p.seq;
     if used+x.amount>p.amount then raise exception 'Refund exceeds original payment'; end if;
     select full_name into strict nm from public.profiles where id=u;
     insert into public.finance_events(actor,author,kind,member,person,note,amount,day,period,target,request_id,line)
       values(u,nm,'Refund',p.member,p.person,(case when p.note like '[Welfare] %' then '[Welfare] ' else '' end)||'Refund for receipt IJC-'||p.seq,x.amount,d,p.period,p.seq,x.id,1) returning seq into ledgerid;
     update club_ops.refunds set status='Completed',bank_reference=ref,refund_day=d,posted_by=u,posted_at=now(),ledger_seq=ledgerid where id=x.id;
   insert into club_ops.history(actor,action,subject) values(u,'Refund completed',rid::text);
 end if;
 if op<>'request_approve' then insert into club_ops.history(actor,action,subject) values(u,'Refund '||op,rid::text); end if;
 update public.finance_control set revision=revision+1 where singleton;
 return jsonb_build_object('id',rid);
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
   if old.kind in ('Assign','Close','Reverse','Refund') or old.day<=c.closed or exists(select 1 from public.finance_events f where f.kind='Refund' and f.target=old.seq) or exists(select 1 from club_ops.refunds r where r.receipt=old.seq and r.status in ('Pending','Approved','Completed')) then raise exception 'Cannot reverse this entry'; end if;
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
 select 1 from live where kind in ('Dues','Levy','Payment','Refund') and member is not null and period is not null group by member,period having sum(case when kind='Payment' then -amount else amount end)<0
 union all select 1 from live l left join live i on i.seq=l.target where l.kind in ('Redemption','Interest') group by l.target,i.amount having i.amount is null or sum(case when l.kind='Redemption' then l.amount else 0 end)>i.amount
 union all select 1 from live where kind='Opening' having count(*)>1)
 then raise exception 'Check for overpayment, duplicate opening balance or invalid investment balance'; end if;
 update public.finance_control set revision=revision+1 where singleton is true;
end $function$
;
revoke all on function public.club_refunds(text,jsonb) from public,anon;
grant execute on function public.club_refunds(text,jsonb) to authenticated;

-- Income refunds must not increase member dues in the published summary.
DO $$ DECLARE f text; BEGIN SELECT pg_get_functiondef('public.publish_totals(boolean)'::regprocedure) INTO f; f:=replace(f,'when kind=''Refund'' then amount else 0 end','when kind=''Refund'' and member is not null and period is not null then amount else 0 end'); EXECUTE f; END $$;
