-- Apply once after operations.sql on an existing project. This adds a private,
-- database-backed officer-role catalog and the admin RPCs used by Club office.
-- New/custom roles default to member permissions; do not grant new permissions
-- without an explicit review of every server-side authorization check.

create table if not exists club_ops.role_catalog (
  name text primary key,
  permission_key text not null default 'member'
    check (permission_key in ('member','admin','president','treasurer','auditor','secretary','welfare','finance')),
  sort_order integer not null default 1000,
  assignable boolean not null default true,
  created_at timestamptz not null default now(),
  check (char_length(name) between 2 and 48)
);
revoke all on club_ops.role_catalog from public, anon, authenticated;

insert into club_ops.role_catalog(name, permission_key, sort_order, assignable) values
  ('Member', 'member', 0, false),
  ('President', 'president', 10, true),
  ('Vice President', 'member', 20, true),
  ('Immediate Past President', 'member', 30, true),
  ('Secretary', 'secretary', 40, true),
  ('Financial Secretary', 'finance', 50, false),
  ('Social/ Welfare Director', 'welfare', 60, true),
  ('PRO', 'member', 70, true),
  ('Chief Whip', 'member', 80, true),
  -- Keep existing finance workflow roles selectable for compatibility.
  ('Treasurer', 'treasurer', 90, true),
  ('Auditor', 'auditor', 100, true),
  -- Keep legacy title aliases assignable so existing installations can reassign them.
  ('General Secretary', 'secretary', 900, true),
  ('Welfare Officer', 'welfare', 910, true)
on conflict (name) do update set
  permission_key = excluded.permission_key,
  sort_order = excluded.sort_order,
  assignable = excluded.assignable;

create or replace function club_ops.permission_key()
returns text language sql stable security definer set search_path = '' as $$
  select case club_ops.office()
    when 'Admin' then 'admin'
    when 'Financial Secretary' then 'finance'
    else coalesce(
      (select r.permission_key from club_ops.role_catalog r where r.name = club_ops.office()),
      'member'
    )
  end
$$;
revoke all on function club_ops.permission_key() from public, anon, authenticated;

create or replace function public.club_role_list()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_admin() or (auth.jwt()->>'aal') is distinct from 'aal2' then
    raise exception 'Verified administrator required';
  end if;
  return coalesce((
    select jsonb_agg(r.name order by r.sort_order, r.name)
    from club_ops.role_catalog r
    where r.name = 'Member' or r.assignable
      or r.permission_key = 'finance'
      or exists (select from club_ops.officers o where o.office = r.name)
  ), '[]'::jsonb);
end $$;

create or replace function club_ops.release_office_for_financial_secretary()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.secretary is not null and new.secretary is distinct from old.secretary then
    delete from club_ops.officers where person = new.secretary;
  end if;
  return new;
end $$;
revoke all on function club_ops.release_office_for_financial_secretary() from public, anon, authenticated;
drop trigger if exists release_office_for_financial_secretary on public.finance_control;
create trigger release_office_for_financial_secretary
  after update of secretary on public.finance_control
  for each row execute function club_ops.release_office_for_financial_secretary();

create or replace function public.club_role_add(p_name text)
returns void language plpgsql security definer set search_path = '' as $$
declare role_name text := btrim(coalesce(p_name, ''));
begin
  if not public.is_admin() or (auth.jwt()->>'aal') is distinct from 'aal2' then
    raise exception 'Verified administrator required';
  end if;
  if char_length(role_name) < 2 or char_length(role_name) > 48
     or role_name !~ '^[A-Za-z0-9][A-Za-z0-9 /&''.-]{1,47}$' then
    raise exception 'Use 2–48 letters, numbers, spaces, or / & . - punctuation';
  end if;
  if lower(role_name) in ('admin', 'member', 'members', 'member*', 'members*', 'ordinary member', 'financial secretary') then
    raise exception 'That role name is reserved';
  end if;
  if exists (select from club_ops.role_catalog r where lower(r.name) = lower(role_name)) then
    raise exception 'That role already exists';
  end if;
  insert into club_ops.role_catalog(name, permission_key, sort_order, assignable)
  values (role_name, 'member',
    coalesce((select max(sort_order) + 1 from club_ops.role_catalog where assignable), 1000), true);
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
    'history', case when elevated and permission in ('admin','auditor') then coalesce((
      select jsonb_agg(h) from (select * from club_ops.history order by id desc limit 100) h
    ), '[]'::jsonb) else '[]'::jsonb end,
    'archive', case when elevated and permission = 'finance' then coalesce((
      select jsonb_agg(jsonb_build_object('id',a.id,'name',p.full_name,'title',a.title,'amount',a.amount,'date',coalesce(a.date,a.created_at::date)))
      from public.contributions a join public.profiles p on p.id = a.user_id
      where a.status = 'Paid' and not exists(select from club_ops.legacy l where l.id = a.id)
    ), '[]'::jsonb) else '[]'::jsonb end
  );
end $$;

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

revoke execute on function public.club_role_list(), public.club_role_add(text), public.club_role_assign(text,uuid) from public, anon;
grant execute on function public.club_role_list(), public.club_role_add(text), public.club_role_assign(text,uuid) to authenticated;
