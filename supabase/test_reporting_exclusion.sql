create or replace view club_ops.official_finance_events as
with recursive excluded(seq) as (
 select e.seq from public.finance_events e join club_ops.test_accounts t on t.member=e.member
 union select e.seq from public.finance_events e join excluded x on x.seq=e.target
)
select e.* from public.finance_events e where not exists(select 1 from excluded x where x.seq=e.seq);
revoke all on club_ops.official_finance_events from public,anon,authenticated;
CREATE OR REPLACE FUNCTION public.accountability(report_year integer DEFAULT NULL::integer)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
 if public.finance_allowed() is not true then raise exception 'Active membership required';end if;
 return (
 with roster as (select id,full_name,membership_number,membership_status,join_date from public.profiles p where not exists(select 1 from club_ops.test_accounts t where t.member=p.id)),
 live as (select e.* from club_ops.official_finance_events e where e.kind in ('Dues','Levy','Payment','Refund') and not exists(select from club_ops.official_finance_events r where r.kind='Reverse' and r.target=e.seq)
 and (report_year is null or extract(year from e.period)=report_year)),
 events as (select id,title,(event_date at time zone 'Africa/Lagos')::date as day from public.events where cancelled_at is null and event_date<=now() and (report_year is null or extract(year from event_date at time zone 'Africa/Lagos')=report_year)),
 totals as (select member,sum(amount) filter(where kind in ('Dues','Levy')) due,sum(case when kind='Payment' then amount when kind='Refund' then -amount else 0 end) paid from live group by member)
 select jsonb_build_object('admin',public.is_admin(),'events',coalesce((select jsonb_agg(e order by day desc) from events e),'[]'),
 'members',coalesce((select jsonb_agg(jsonb_build_object(
 'id',p.id,'name',p.full_name,'number',p.membership_number,'status',p.membership_status,'joined',p.join_date,
 'office',case when p.id=(select secretary from public.finance_control) then 'Financial Secretary' else (select office from club_ops.officers where person=p.id) end,
 'due',coalesce(t.due,0),'paid',coalesce(t.paid,0),
 'archive',coalesce((select sum(c.amount) from public.contributions c where c.user_id=p.id and c.status='Paid' and (report_year is null or extract(year from coalesce(c.date,c.created_at::date))=report_year)
 and not exists(select from club_ops.legacy l join club_ops.official_finance_events f on f.request_id=l.ref and f.kind='Payment' where l.id=c.id)),0),
 'attended',coalesce((select jsonb_agg(distinct e.id) from events e join public.event_attendance a on a.event_id=e.id where a.member_id=p.id and (p.join_date is null or e.day>=p.join_date)),'[]'),
 'records',coalesce((select jsonb_agg(jsonb_build_object('category',d.category,'title',d.title,'day',d.day) order by d.day desc) from club_ops.distinctions d where d.member=p.id and (report_year is null or extract(year from d.day)=report_year)),'[]'),
 'projects',(select count(*) from public.member_progress m where m.member_id=p.id and m.entry_type='project' and (report_year is null or extract(year from m.occurred_on)=report_year))
 ) order by p.full_name) from roster p left join totals t on t.member=p.id),'[]')));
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
      where not exists(select 1 from club_ops.test_accounts t where t.member=a.user_id) and a.status = 'Paid' and not exists(select from club_ops.legacy l where l.id = a.id)
    ), '[]'::jsonb) else '[]'::jsonb end
  );
end $function$
;
CREATE OR REPLACE FUNCTION public.finance_read()
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
 if not public.finance_allowed() then raise exception 'Active membership or verified admin required'; end if;
 return (select jsonb_build_object(
 'admin',public.is_admin(),'secretary',c.secretary,'closed',c.closed,'me',auth.uid(),
 'verified',coalesce(auth.jwt()->>'aal'='aal2',false),
 'people',coalesce((select jsonb_agg(jsonb_build_object('id',id,'name',full_name||' · '||coalesce(membership_number,left(id::text,8))) order by full_name)
 from public.profiles where (public.is_admin() or c.secretary=auth.uid()) and membership_status in ('Active','Dues Paid') and not exists(select 1 from club_ops.test_accounts t where t.member=profiles.id)),'[]'),
 'events',coalesce((select jsonb_agg(to_jsonb(e)-'actor'-'request_id'-'line' order by seq desc) from club_ops.official_finance_events e),'[]'))
 from public.finance_control c);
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
 'outstanding',sum(case when kind in ('Dues','Levy') then amount when kind='Payment' then -amount when kind='Refund' and member is not null and period is not null then amount else 0 end))
 from club_ops.official_finance_events e where kind not in ('Close','Reverse','Assign') and not exists(select from club_ops.official_finance_events r where r.kind='Reverse' and r.target=e.seq) having count(*)>0;
 if not found then raise exception 'Empty ledger'; end if;
 end if;
end $function$
;
create or replace function club_ops.refresh_official_publication() returns trigger language plpgsql security definer set search_path='' as $$
begin
 update club_ops.finance_publication set summary=(select jsonb_build_object('published',now(),'cash',coalesce(sum(case when kind in ('Opening','Payment','Income','Redemption','Interest') then amount when kind in ('Expense','Investment','Refund') then -amount else 0 end),0),'invested',coalesce(sum(case when kind='Investment' then amount when kind='Redemption' then -amount else 0 end),0),'outstanding',coalesce(sum(case when kind in ('Dues','Levy') then amount when kind='Payment' then -amount when kind='Refund' and member is not null and period is not null then amount else 0 end),0)) from club_ops.official_finance_events e where not exists(select 1 from club_ops.official_finance_events r where r.kind='Reverse' and r.target=e.seq));
 return null;
end $$;
revoke all on function club_ops.refresh_official_publication() from public,anon,authenticated;
drop trigger if exists refresh_official_test_designation on club_ops.test_accounts;
create trigger refresh_official_test_designation after insert or delete on club_ops.test_accounts for each statement execute function club_ops.refresh_official_publication();
drop trigger if exists refresh_official_ledger on public.finance_events;
create trigger refresh_official_ledger after insert or update or delete on public.finance_events for each statement execute function club_ops.refresh_official_publication();
