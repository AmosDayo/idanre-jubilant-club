-- Add verified administrator capabilities without changing officer assignments.
BEGIN;
CREATE OR REPLACE FUNCTION public.club_action(payload jsonb)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
  elsif op = 'Schedule' and (permission = 'finance' or (public.is_admin() and (auth.jwt()->>'aal')='aal2')) then
    if amt is null or amt < 0 or amt > 99999999 or round(amt,2) <> amt then raise exception 'Invalid amount'; end if;
    if not exists(select 1 from public.finance_control where secretary is not null) then raise exception 'Assign a Financial Secretary before scheduling'; end if;
    insert into club_ops.billing values(true, (select secretary from public.finance_control), amt, (date_trunc('month',today) + interval '1 month')::date)
    on conflict(id) do update set owner_id = actor, amount = amt, begins = excluded.begins;
  elsif op = 'Identity' and public.is_admin() then
    if length(payload::text) > 8500 then raise exception 'Please shorten the content'; end if;
    insert into club_ops.identity values(true, jsonb_build_object('email',payload->>'email','history',payload->>'history','welcome',payload->>'welcome','rules',payload->>'rules','crest',payload->>'crest','impact',payload->>'impact'))
    on conflict(id) do update set info = excluded.info;
  elsif op = 'Create' and (
    k in ('Welfare','Dispute')
    or (k in ('Meeting','Project','Poll') and (public.is_admin() or permission in ('secretary','president')))
    or (k in ('Expense','Budget') and (permission = 'finance' or (public.is_admin() and (auth.jwt()->>'aal')='aal2')))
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
      and (((permission = 'treasurer' or (public.is_admin() and (auth.jwt()->>'aal')='aal2')) and x.stage = 'Open') or ((permission = 'president' or (public.is_admin() and (auth.jwt()->>'aal')='aal2')) and x.stage = 'Verified' and actor <> x.first_review)) then
      update club_ops.cases set first_review = coalesce(first_review,actor), final_review = case when x.stage = 'Verified' then actor end,
        stage = case when op = 'Reject' then 'Rejected' when x.stage = 'Open' then 'Verified' else 'Approved' end where id = subject;
    elsif op = 'Resolve' and x.stage = 'Open'
      and ((k = 'Dispute' and (permission = 'finance' or (public.is_admin() and (auth.jwt()->>'aal')='aal2'))) or (k = 'Welfare' and (permission = 'welfare' or (public.is_admin() and (auth.jwt()->>'aal')='aal2')))
        or (k in ('Meeting','Project') and (public.is_admin() or permission in ('secretary','president'))))
      and length(note) between 3 and 1200 then
      update club_ops.cases set stage = 'Closed', response = note, final_review = actor where id = subject;
    else raise exception 'Action unavailable for this role or stage'; end if;
  end if;
  insert into club_ops.history(actor,action,subject) values(actor,op || ' ' || coalesce(k,''),coalesce(subject::text,person_id::text,''));
  update public.finance_control set revision = revision + 1 where singleton is true;
end $function$
;
CREATE OR REPLACE FUNCTION public.club_overview()
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
          (kind = 'Welfare' and (permission = 'welfare' or (public.is_admin() and (auth.jwt()->>'aal')='aal2')))
          or (kind = 'Dispute' and (permission = 'finance' or (public.is_admin() and (auth.jwt()->>'aal')='aal2')))
          or (kind = 'Expense' and (permission in ('president','treasurer','auditor','finance') or (public.is_admin() and (auth.jwt()->>'aal')='aal2')))
        ))
    ), '[]'::jsonb),
    'history', case when elevated and (public.is_admin() or permission = 'auditor') then coalesce((
      select jsonb_agg(h) from (select * from club_ops.history order by id desc limit 100) h
    ), '[]'::jsonb) else '[]'::jsonb end,
    'archive', case when elevated and (permission = 'finance' or (public.is_admin() and (auth.jwt()->>'aal')='aal2')) then coalesce((
      select jsonb_agg(jsonb_build_object('id',a.id,'name',p.full_name,'title',a.title,'amount',a.amount,'date',coalesce(a.date,a.created_at::date)))
      from public.contributions a join public.profiles p on p.id = a.user_id
      where a.status = 'Paid' and not exists(select from club_ops.legacy l where l.id = a.id)
    ), '[]'::jsonb) else '[]'::jsonb end
  );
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
   if old.kind in ('Assign','Close','Reverse') or old.day<=c.closed then raise exception 'Cannot reverse this entry'; end if;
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
CREATE OR REPLACE FUNCTION public.finance_post(items jsonb, token uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  j jsonb;
  x club_ops.cases;
  a public.contributions;
  cleaned jsonb := '[]';
  bill date;
  actor uuid := auth.uid();
begin
  perform from public.finance_control for update;
  if not public.finance_allowed() or (auth.jwt()->>'aal') is distinct from 'aal2' then
    raise exception 'Verification required';
  end if;
  if jsonb_array_length(items) not between 1 and 500 then
    raise exception 'Expected 1–500 rows';
  end if;
  if exists(select from public.finance_events where request_id = token) then
    raise exception 'Request already posted';
  end if;
  for j in select * from jsonb_array_elements(items) loop
    if j->>'kind' = 'Legacy' then
      if (club_ops.office() <> 'Financial Secretary' and not (public.is_admin() and (auth.jwt()->>'aal')='aal2')) or jsonb_array_length(items) <> 1 then raise exception 'Secretary only'; end if;
      select * into strict a from public.contributions where id = (j->>'source')::uuid and status = 'Paid';
      insert into club_ops.legacy values (a.id, token);
      bill := date_trunc('month', coalesce(a.date, a.created_at::date))::date;
      j := jsonb_build_object('day', coalesce(a.date, a.created_at::date),'member', a.user_id,'amount', a.amount,'period', bill,'note', 'Reviewed archive payment');
      if items->0->>'class' = 'Income' then
        j := j || '{"kind":"Income"}'::jsonb;
      else
        if exists(select from public.finance_events where member = a.user_id and period = bill and kind in ('Dues','Levy','Payment')) then raise exception 'Existing activity this month. Reconcile manually before importing.'; end if;
        cleaned := cleaned || jsonb_build_array(j || jsonb_build_object('kind', case when items->0->>'class' = 'Levy' then 'Levy' else 'Dues' end));
        j := j || '{"kind":"Payment"}'::jsonb;
      end if;
    end if;
    if j->>'kind' = 'Expense' then
      select * into x from club_ops.cases where kind = 'Expense' and id = (j->>'approval')::uuid and stage = 'Approved' and author = actor for update;
      if not found or x.first_review = actor or x.final_review = actor then raise exception 'Submit expenses in Club office for review before posting'; end if;
      j := jsonb_build_object('kind','Expense','amount',x.amount,'day',x.day,'note',x.detail);
      update club_ops.cases set stage = 'Posted' where id = x.id;
    end if;
    if j->>'kind' = 'Dues' and (
      exists(select from public.finance_events e where member = (j->>'member')::uuid and period = date_trunc('month',(j->>'period')::date)::date and kind = 'Dues' and not exists(select from public.finance_events r where r.kind = 'Reverse' and r.target = e.seq))
      or exists(select from jsonb_array_elements(cleaned) z where z->>'kind' = 'Dues' and z->>'member' = j->>'member' and left(z->>'period',7) = left(j->>'period',7))
    ) then raise exception 'Dues already charged for that member and month'; end if;
    cleaned := cleaned || jsonb_build_array(j);
  end loop;
  if jsonb_array_length(items) > 1 or items->0->>'imported' = 'true' then
    insert into club_ops.imports values((select md5(string_agg(v::text, '|' order by v::text)) from jsonb_array_elements(items) v), actor) on conflict do nothing;
    if not found then raise exception 'This batch has already been posted'; end if;
  end if;
  perform club_ops.finance_post(cleaned, token);
  if items->0->>'kind' = 'Assign' then delete from club_ops.billing where id is true; end if;
end $function$
;
CREATE OR REPLACE FUNCTION public.club_payment_can_review()
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
 select auth.uid() is not null and public.finance_allowed() and (auth.jwt()->>'aal')='aal2' and (club_ops.permission_key() in ('finance','treasurer','auditor') or (public.is_admin() and (auth.jwt()->>'aal')='aal2'))
$function$
;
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
 if s.member=actor then raise exception 'Own submission cannot be reviewed';end if;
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
 insert into public.notifications(user_id,type,related_id,title,body,href) values(s.member,'announcement',md5('payment-decision-'||p_id::text)::uuid,'Payment submission reviewed','Your payment submission is '||lower(p_action)||'. Open your payment submissions to see the decision.','/dashboard/payments') on conflict do nothing;
end $function$
;
CREATE OR REPLACE FUNCTION public.club_payment_list()
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare reviewer_access boolean:=coalesce(public.club_payment_can_review(),false); admin_access boolean:=coalesce(public.is_admin(),false); officer_access boolean:=coalesce(club_ops.permission_key() in ('finance','treasurer','auditor'),false);
begin
 if auth.uid() is null or public.finance_allowed() is not true then raise exception 'Active membership required';end if;
 return jsonb_build_object('verification_required',officer_access and not reviewer_access,'can_approve',reviewer_access and (club_ops.permission_key()='finance' or (public.is_admin() and (auth.jwt()->>'aal')='aal2')),'can_review',reviewer_access,'admin',admin_access,'pending_count',case when reviewer_access or admin_access or officer_access then (select count(*) from public.club_payment_submissions where status='Pending') else (select count(*) from public.club_payment_submissions where member=auth.uid() and status='Pending') end,'rows',coalesce((select jsonb_agg((to_jsonb(s)-'proof_path')||jsonb_build_object('member_name',coalesce(p.full_name,'Former member'),'proof_path',case when reviewer_access or s.member=auth.uid() then s.proof_path end) order by (s.status='Pending') desc,s.created_at desc) from (select * from public.club_payment_submissions where member=auth.uid() or reviewer_access order by (status='Pending') desc,created_at desc limit 200) s left join public.profiles p on p.id=s.member),'[]'::jsonb));
end $function$
;
CREATE OR REPLACE FUNCTION public.member_intake(op text, payload jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare u uuid:=auth.uid(); m uuid:=(payload->>'member')::uuid; x club_ops.member_entries; j jsonb; items jsonb:='[]'; 
 elevated boolean:=coalesce(auth.jwt()->>'aal'='aal2',false); admin_ok boolean:=coalesce(public.is_admin(),false) and elevated;
 sec boolean:=(club_ops.office()='Financial Secretary' or admin_ok) and elevated;
begin
 if u is null or public.finance_allowed() is not true then raise exception 'Active membership required'; end if;
 if op='list' then
 return coalesce((select jsonb_agg(jsonb_build_object('id',a.id,'name',p.full_name,'kind',a.kind,'mode',a.mode,'amount',a.amount,'day',a.day,'period',a.period,'note',a.note,
 'reference',case when admin_ok or sec then a.reference end,
 'stage',case when exists(select from public.finance_events e join public.finance_events r on r.target=e.seq and r.kind='Reverse' where e.request_id=a.id) then 'Reversal recorded' else a.stage end) order by a.created desc)
 from club_ops.member_entries a join public.profiles p on p.id=a.member where
 (m is null and sec and a.stage='Pending') or (a.member=m and (admin_ok or sec or a.stage='Posted'))),'[]'::jsonb);
 elsif op='submit' and admin_ok then
 if not exists(select from public.profiles where id=m and role='member' and membership_status in ('Active','Dues Paid')) then raise exception 'Select an active member'; end if;
 if (payload->>'day')::date not between date '1900-01-01' and (now() at time zone 'Africa/Lagos')::date or
 ((payload->>'kind'='Giving') is distinct from (payload->>'mode'='Gift')) or
 (payload->>'kind'<>'Giving' and coalesce(payload->>'period','') !~ '^[1-9][0-9]{3}-(0[1-9]|1[0-2])-01$') then raise exception 'Check date and billing period'; end if;
 insert into club_ops.member_entries(author,member,kind,mode,amount,day,period,note,reference)
 values(u,m,payload->>'kind',payload->>'mode',(payload->>'amount')::numeric,(payload->>'day')::date,case when payload->>'kind'<>'Giving' then (payload->>'period')::date end,btrim(payload->>'note'),btrim(payload->>'reference'));
 elsif op in ('post','decline') and sec then
 perform from public.finance_control for update;
 if not sec then raise exception 'Verified Financial Secretary required'; end if; select * into strict x from club_ops.member_entries where id=(payload->>'id')::uuid and stage='Pending' for update;
 if x.author=u or x.member=u then raise exception 'Separate reviewer required'; end if;
 if op='post' then
 j:=jsonb_build_object('member',x.member,'day',x.day,'period',x.period,'note',x.kind||' · '||x.note,'amount',x.amount);
 if x.mode in ('Charge','Both') then
 if exists(select from public.finance_events e where e.member=x.member and e.period=x.period and e.kind=x.kind and (x.kind='Dues' or e.amount=x.amount) and not exists(select from public.finance_events r where r.kind='Reverse' and r.target=e.seq)) then raise exception 'Existing charge. Decline and submit payment only if applicable.'; end if;
 items:=items||jsonb_build_array(j||jsonb_build_object('kind',x.kind));
 end if;
 if x.mode in ('Payment','Both','Gift') then
 items:=items||jsonb_build_array(j||jsonb_build_object('kind',case when x.mode='Gift' then 'Income' else 'Payment' end));
 end if;
 perform public.finance_post(items,x.id);
 end if;
 update club_ops.member_entries set stage=case when op='post' then 'Posted' else 'Declined' end,reviewer=u,reviewed=now() where id=x.id;
 else raise exception 'Verified officer required'; end if;
 return 'true'::jsonb;
end $function$
;
CREATE OR REPLACE FUNCTION public.expense_file_allowed(object_name text, writing boolean)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
 select public.finance_allowed() and auth.jwt()->>'aal'='aal2' and exists(
 select from club_ops.cases c where c.kind='Expense'
 and split_part(object_name,'/',1)=c.id::text and object_name ~ '^[a-f0-9-]+/[a-f0-9-]+\.(pdf|jpg|png)$'
 and case when writing then c.author=auth.uid() and c.stage='Open' and (club_ops.office()='Financial Secretary' or (public.is_admin() and (auth.jwt()->>'aal')='aal2'))
 else (club_ops.office() in ('Financial Secretary','President','Treasurer','Auditor') or (public.is_admin() and (auth.jwt()->>'aal')='aal2')) end)
$function$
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
 'cash',sum(case when kind in ('Opening','Payment','Income','Redemption','Interest') then amount when kind in ('Expense','Investment') then -amount else 0 end),
 'invested',sum(case when kind='Investment' then amount when kind='Redemption' then -amount else 0 end),
 'outstanding',sum(case when kind in ('Dues','Levy') then amount when kind='Payment' then -amount else 0 end))
 from public.finance_events e where kind not in ('Close','Reverse','Assign') and not exists(select from public.finance_events r where r.kind='Reverse' and r.target=e.seq) having count(*)>0;
 if not found then raise exception 'Empty ledger'; end if;
 end if;
end $function$
;
COMMIT;
