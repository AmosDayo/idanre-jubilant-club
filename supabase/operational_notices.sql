-- Service-only, idempotent additions to the existing daily club scheduler.
create or replace function public.club_operational_notices() returns integer
language plpgsql security definer set search_path='' as $$
declare d date:=(now() at time zone 'Africa/Lagos')::date; w date:=date_trunc('week',d)::date; n integer:=0; added integer; pref public.club_notice_preferences%rowtype;
begin
 select * into pref from public.club_notice_preferences where id;
 if pref.action_reminders then
  insert into public.notifications(user_id,type,related_id,title,body,href)
  select p.id,'announcement',md5('meeting-deadline-'||a.id::text||'-'||w::text)::uuid,
    'Meeting action reminder','A confirmed meeting action is due on '||to_char(a.due_date,'DD Mon YYYY')||'. Review your assigned actions in the secure portal.','/dashboard#meeting-actions'
  from public.club_meeting_actions a join public.profiles p on p.id=a.assignee join auth.users u on u.id=p.id
  where a.status='Pending' and a.due_date<=d+3 and p.membership_status in ('Active','Dues Paid')
    and u.deleted_at is null and (u.banned_until is null or u.banned_until<=now())
    and not exists(select 1 from club_ops.test_accounts t where t.member=p.id)
  on conflict do nothing;
  get diagnostics added=row_count;n:=n+added;
 end if;
 if pref.weekly_briefings then
  insert into public.notifications(user_id,type,related_id,title,body,href)
  select p.id,'announcement',md5('executive-operational-brief-'||w::text)::uuid,
    'Weekly executive briefing','Review the latest authorised financial position, membership applications, project status and overdue actions in the executive dashboard. Figures are calculated from current records when opened.','/admin'
  from public.profiles p join auth.users u on u.id=p.id
  where p.role='admin' and u.deleted_at is null and (u.banned_until is null or u.banned_until<=now())
    and not exists(select 1 from club_ops.test_accounts t where t.member=p.id)
  on conflict do nothing;
  get diagnostics added=row_count;n:=n+added;
 end if;
 return n;
end $$;
revoke all on function public.club_operational_notices() from public,anon,authenticated;
grant execute on function public.club_operational_notices() to service_role;
