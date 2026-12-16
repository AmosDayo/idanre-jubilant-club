-- Apply after finance, operations, office roles and secretary transfer scripts.
-- Administrator access and the verified active secretary appointment are independent.
begin;
create or replace function club_ops.finance_post(items jsonb, token uuid) returns void language plpgsql security definer set search_path='' as $$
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
 elsif c.secretary is distinct from auth.uid() or not exists(select 1 from public.profiles where id=auth.uid() and membership_status in ('Active','Dues Paid')) then raise exception 'Secretary required';
 elsif k='Close' then
   if d<=c.closed or jsonb_array_length(items)<>1 then raise exception 'Choose a later closing date'; end if;
   a:=0; update public.finance_control set closed=d where singleton is true;
 elsif k='Reverse' then
   select * into strict old from public.finance_events where seq=t;
   if old.kind in ('Assign','Close','Reverse') or old.day<=c.closed then raise exception 'Cannot reverse this entry'; end if;
   d:=old.day; a:=0;
 elsif d<=c.closed or (a=0 and k<>'Reconcile') then raise exception 'Period closed or amount missing';
 end if;
 if k not in ('Assign','Dues','Levy','Payment') then m:=null; end if;
 who:=null;
 if m is not null then
   select full_name||' · '||coalesce(membership_number,left(id::text,8)) into strict who from public.profiles where id=m and membership_status in ('Active','Dues Paid') and (k='Assign' or role='member');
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
end $$;

create or replace function club_ops.office() returns text language sql stable set search_path='' as $$
 select case when exists(select 1 from public.finance_control c join public.profiles p on p.id=c.secretary where c.singleton and p.id=auth.uid() and p.membership_status in ('Active','Dues Paid')) then 'Financial Secretary'
 when public.is_admin() then 'Admin'
 else coalesce((select o.office from club_ops.officers o join public.profiles p on p.id=o.person where o.person=auth.uid() and p.membership_status in ('Active','Dues Paid')),'Member') end
$$;
create or replace function public.club_action(payload jsonb)
returns void language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := auth.uid();
  role_name text;
  permission text;
  op text := payload->>'action';
  k text := payload->>'kind';
  note text := trim(payload->>'detail');
  person_id uuid := nullif(payload->>'person','')::uuid;
  subject uuid := nullif(payload->>'id','')::uuid;
  x club_ops.cases;
  nm text;
  amt numeric := nullif(payload->>'amount','')::numeric;
  today date := (now() at time zone 'Africa/Lagos')::date;
  d date := coalesce(nullif(payload->>'day','')::date, today);
begin
  perform from public.finance_control for update;
  if not public.finance_allowed() then raise exception 'Active membership required'; end if;
  role_name := club_ops.office();
  permission := club_ops.permission_key();
  if not coalesce((op = 'Create' and k in ('Welfare','Dispute')) or op in ('Yes','No'), false)
     and (auth.jwt()->>'aal') is distinct from 'aal2' then
    raise exception 'Authenticator verification required';
  end if;
  select full_name into nm from public.profiles where id = actor;

  if op = 'Office' and public.is_admin() then
    if not exists (
      select from club_ops.role_catalog r where r.name = k and r.permission_key <> 'finance'
        and (r.assignable or exists (select from club_ops.officers o where o.office = r.name))
    ) then raise exception 'Unknown or unavailable office role'; end if;
    if person_id is not null and not exists (
      select from public.profiles p where p.id = person_id
        and p.membership_status in ('Active','Dues Paid')
    ) then raise exception 'Choose an active member'; end if;
    if person_id is not null then
      delete from club_ops.officers where person = person_id;
      update public.finance_control set secretary = null where singleton is true and secretary = person_id;
      delete from club_ops.billing where owner_id = person_id;
    end if;
    delete from club_ops.officers where office = k;
    if person_id is not null then insert into club_ops.officers(office, person) values (k, person_id); end if;
  elsif op = 'Schedule' and permission = 'finance' then
    if amt is null or amt < 0 or amt > 99999999 or round(amt,2) <> amt then raise exception 'Invalid amount'; end if;
    insert into club_ops.billing values(true, actor, amt, (date_trunc('month',today) + interval '1 month')::date)
    on conflict(id) do update set owner_id = actor, amount = amt, begins = excluded.begins;
  elsif op = 'Identity' and public.is_admin() then
    if length(payload::text) > 8500 then raise exception 'Please shorten the content'; end if;
    insert into club_ops.identity values(true, jsonb_build_object('email',payload->>'email','history',payload->>'history','welcome',payload->>'welcome','rules',payload->>'rules','crest',payload->>'crest','impact',payload->>'impact'))
    on conflict(id) do update set info = excluded.info;
  elsif op = 'Create' and (
    k in ('Welfare','Dispute')
    or (k in ('Meeting','Project','Poll') and (public.is_admin() or permission in ('secretary','president')))
    or (k in ('Expense','Budget') and permission = 'finance')
  ) then
    if coalesce(length(note),0) not between 3 and 1200 or not isfinite(d) or d not between date '1900-01-01' and date '9999-12-31' then raise exception 'Check date and description'; end if;
    if k in ('Expense','Budget') and (amt is null or amt <= 0 or amt > 9999999999 or amt <> round(amt,2) or (k = 'Expense' and d > today)) then raise exception 'Invalid amount, date or description'; end if;
    if k = 'Poll' and d < today then raise exception 'Poll has expired'; end if;
    insert into club_ops.cases(kind,author,label,detail,amount,day) values(k,actor,nm,note,amt,d) returning id into subject;
  else
    select * into strict x from club_ops.cases where id = subject for update;
    k := x.kind;
    if op in ('Yes','No') and k = 'Poll' and x.stage = 'Open' and today <= x.day then
      insert into club_ops.ballots values(subject,actor,op = 'Yes'); return;
    elsif op = 'Close' and k = 'Poll' and today > x.day and (public.is_admin() or permission in ('secretary','president')) then
      update club_ops.cases set stage = 'Closed' where id = subject;
    elsif k = 'Expense' and op in ('Approve','Reject') and x.author <> actor
      and ((permission = 'treasurer' and x.stage = 'Open') or (permission = 'president' and x.stage = 'Verified' and actor <> x.first_review)) then
      update club_ops.cases set first_review = coalesce(first_review,actor), final_review = case when permission = 'president' then actor end,
        stage = case when op = 'Reject' then 'Rejected' when permission = 'treasurer' then 'Verified' else 'Approved' end where id = subject;
    elsif op = 'Resolve' and x.stage = 'Open'
      and ((k = 'Dispute' and permission = 'finance') or (k = 'Welfare' and permission = 'welfare')
        or (k in ('Meeting','Project') and (public.is_admin() or permission in ('secretary','president'))))
      and length(note) between 3 and 1200 then
      update club_ops.cases set stage = 'Closed', response = note, final_review = actor where id = subject;
    else raise exception 'Action unavailable for this role or stage'; end if;
  end if;
  insert into club_ops.history(actor,action,subject) values(actor,op || ' ' || coalesce(k,''),coalesce(subject::text,person_id::text,''));
  update public.finance_control set revision = revision + 1 where singleton is true;
end $$;


create or replace function public.club_overview()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  role_name text := club_ops.office();
  permission text := club_ops.permission_key();
  elevated boolean := coalesce(auth.jwt()->>'aal' = 'aal2', false);
begin
  if not public.finance_allowed() then raise exception 'Active membership required'; end if;
  return jsonb_build_object(
    'role', role_name,
    'verified', elevated,
    'me', auth.uid(),
    'monthly', (select amount from club_ops.billing where owner_id = (select secretary from public.finance_control)),
    'officers', coalesce((select jsonb_object_agg(office, person) from club_ops.officers), '{}'::jsonb),
    'cases', coalesce((
      select jsonb_agg(to_jsonb(c) || jsonb_build_object(
        'voted', exists(select from club_ops.ballots where issue = c.id and voter = auth.uid()),
        'yes', case when stage = 'Closed' then (select count(*) from club_ops.ballots where issue = c.id and choice) end,
        'no', case when stage = 'Closed' then (select count(*) from club_ops.ballots where issue = c.id and not choice) end
      ) order by created desc)
      from club_ops.cases c
      where kind in ('Meeting','Project','Poll','Budget') or author = auth.uid()
        or (elevated and (
          (kind = 'Welfare' and permission = 'welfare')
          or (kind = 'Dispute' and permission = 'finance')
          or (kind = 'Expense' and permission in ('president','treasurer','auditor','finance'))
        ))
    ), '[]'::jsonb),
    'history', case when elevated and (public.is_admin() or permission = 'auditor') then coalesce((
      select jsonb_agg(h) from (select * from club_ops.history order by id desc limit 100) h
    ), '[]'::jsonb) else '[]'::jsonb end,
    'archive', case when elevated and permission = 'finance' then coalesce((
      select jsonb_agg(jsonb_build_object('id',a.id,'name',p.full_name,'title',a.title,'amount',a.amount,'date',coalesce(a.date,a.created_at::date)))
      from public.contributions a join public.profiles p on p.id = a.user_id
      where a.status = 'Paid' and not exists(select from club_ops.legacy l where l.id = a.id)
    ), '[]'::jsonb) else '[]'::jsonb end
  );
end $$;


revoke execute on function club_ops.finance_post(jsonb,uuid) from public,anon,authenticated;
-- Recheck the secretary appointment while holding the control lock for intake.
do $patch$
declare d text;
begin
 if to_regprocedure('public.member_intake(text,jsonb)') is not null then
 d:=pg_get_functiondef('public.member_intake(text,jsonb)'::regprocedure);
 d:=replace(d,'select * into strict x from club_ops.member_entries','if club_ops.office() <> ''Financial Secretary'' then raise exception ''Verified Financial Secretary required''; end if; select * into strict x from club_ops.member_entries');
 execute d;
 end if;
end $patch$;
commit;
