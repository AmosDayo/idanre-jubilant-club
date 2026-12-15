-- Apply after office_roles.sql to allow every active directory member,
-- including administrator accounts, to hold an officer appointment.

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

  if op = 'Office' and role_name = 'Admin' then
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
  elsif op = 'Schedule' and role_name = 'Financial Secretary' then
    if amt is null or amt < 0 or amt > 99999999 or round(amt,2) <> amt then raise exception 'Invalid amount'; end if;
    insert into club_ops.billing values(true, actor, amt, (date_trunc('month',today) + interval '1 month')::date)
    on conflict(id) do update set owner_id = actor, amount = amt, begins = excluded.begins;
  elsif op = 'Identity' and role_name = 'Admin' then
    if length(payload::text) > 8500 then raise exception 'Please shorten the content'; end if;
    insert into club_ops.identity values(true, jsonb_build_object('email',payload->>'email','history',payload->>'history','welcome',payload->>'welcome','rules',payload->>'rules','crest',payload->>'crest','impact',payload->>'impact'))
    on conflict(id) do update set info = excluded.info;
  elsif op = 'Create' and (
    k in ('Welfare','Dispute')
    or (k in ('Meeting','Project','Poll') and (role_name = 'Admin' or permission in ('secretary','president')))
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
    elsif op = 'Close' and k = 'Poll' and today > x.day and (role_name = 'Admin' or permission in ('secretary','president')) then
      update club_ops.cases set stage = 'Closed' where id = subject;
    elsif k = 'Expense' and op in ('Approve','Reject') and x.author <> actor
      and ((permission = 'treasurer' and x.stage = 'Open') or (permission = 'president' and x.stage = 'Verified' and actor <> x.first_review)) then
      update club_ops.cases set first_review = coalesce(first_review,actor), final_review = case when permission = 'president' then actor end,
        stage = case when op = 'Reject' then 'Rejected' when permission = 'treasurer' then 'Verified' else 'Approved' end where id = subject;
    elsif op = 'Resolve' and x.stage = 'Open'
      and ((k = 'Dispute' and permission = 'finance') or (k = 'Welfare' and permission = 'welfare')
        or (k in ('Meeting','Project') and (role_name = 'Admin' or permission in ('secretary','president'))))
      and length(note) between 3 and 1200 then
      update club_ops.cases set stage = 'Closed', response = note, final_review = actor where id = subject;
    else raise exception 'Action unavailable for this role or stage'; end if;
  end if;
  insert into club_ops.history(actor,action,subject) values(actor,op || ' ' || coalesce(k,''),coalesce(subject::text,person_id::text,''));
  update public.finance_control set revision = revision + 1 where singleton is true;
end $$;

create or replace function public.club_role_assign(p_role text, p_person uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_admin() or (auth.jwt()->>'aal') is distinct from 'aal2' then
    raise exception 'Verified administrator required';
  end if;
  if not exists (
    select from club_ops.role_catalog r
    where r.name = p_role and r.permission_key <> 'finance'
      and (r.assignable or exists (select from club_ops.officers o where o.office = r.name))
  ) then
    raise exception 'Choose a managed officer role';
  end if;
  perform public.club_action(jsonb_build_object(
    'action', 'Office', 'kind', p_role, 'person', coalesce(p_person::text, '')
  ));
end $$;

revoke execute on function public.club_action(jsonb) from public, anon;
grant execute on function public.club_action(jsonb) to authenticated;
revoke execute on function public.club_role_assign(text,uuid) from public, anon;
grant execute on function public.club_role_assign(text,uuid) to authenticated;
