-- Official records use the same active-member/MFA gate as the ledger.
create or replace view public.member_shared_progress with (security_barrier=true) as
 select m.id,m.member_id,m.entry_type,m.title,null::text description,m.occurred_on
 from public.member_progress m join public.profiles p on p.id=m.member_id
 where public.finance_allowed() and p.membership_status in ('Active','Dues Paid')
 and m.entry_type in ('meeting','attendance','project','community_service');
create or replace view public.member_shared_contributions with (security_barrier=true) as
 select c.id,c.user_id member_id,c.title,c.amount,c.status,coalesce(c.date,c.created_at::date) date
 from public.contributions c join public.profiles p on p.id=c.user_id
 where public.finance_allowed() and p.membership_status in ('Active','Dues Paid');
create or replace view public.member_directory with (security_barrier=true) as
 select p.id,p.full_name,case when share_avatar then avatar_url end avatar_url,
 case when share_bio then bio end bio,case when share_occupation then occupation end occupation,
 join_date,role,membership_status,
 (select coalesce(sum(c.amount),0) from public.contributions c where c.user_id=p.id and c.status='Paid') recorded_payment,
 (select count(*) from public.member_progress m where m.member_id=p.id and m.entry_type in ('attendance','meeting','project','community_service')) club_participation,
 greatest(0,extract(year from age(current_date,join_date))::int) years_in_club,membership_number,
 case when p.id=(select c.secretary from public.finance_control c where c.singleton)
   then 'Financial Secretary'
   else coalesce((select o.office from club_ops.officers o where o.person=p.id),'Members*')
 end club_position
 from public.profiles p where public.finance_allowed() and membership_status in ('Active','Dues Paid');
revoke all on public.member_directory,public.member_shared_progress,public.member_shared_contributions from public,anon,authenticated;
grant select on public.member_directory,public.member_shared_progress,public.member_shared_contributions to authenticated;

create table club_ops.distinctions(
 id uuid primary key default gen_random_uuid(),member uuid not null references public.profiles(id),
 category text not null check(category in ('Leadership','Committee','Award','Project','Recognition')),
 title text not null check(length(trim(title)) between 1 and 140),day date not null,
 officer uuid not null,unique(member,category,title,day));
revoke all on club_ops.distinctions from public,anon,authenticated;
create function public.record_distinction(person uuid,category_name text,heading text,record_day date)
returns void language plpgsql security definer set search_path='' as $$
begin
 if public.is_admin() is not true or (auth.jwt()->>'aal') is distinct from 'aal2' or not exists(select from public.profiles where id=person and role='member' and membership_status in ('Active','Dues Paid')) then raise exception 'Verified administrator and active member required';end if;
 insert into club_ops.distinctions(member,category,title,day,officer) values(person,category_name,trim(heading),record_day,auth.uid());
 insert into club_ops.history(actor,action,subject) values(auth.uid(),'Member distinction',person::text);
end $$;
create function public.accountability(report_year integer default null) returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
 if public.finance_allowed() is not true then raise exception 'Active membership required';end if;
 return (
 with roster as (select id,full_name,membership_number,membership_status,join_date from public.profiles where role='member' and membership_status in ('Active','Dues Paid')),
 live as (select e.* from public.finance_events e where e.kind in ('Dues','Levy','Payment') and not exists(select from public.finance_events r where r.kind='Reverse' and r.target=e.seq)
 and (report_year is null or extract(year from e.period)=report_year)),
 events as (select id,title,(event_date at time zone 'Africa/Lagos')::date as day from public.events where cancelled_at is null and event_date<=now() and (report_year is null or extract(year from event_date at time zone 'Africa/Lagos')=report_year)),
 totals as (select member,sum(amount) filter(where kind in ('Dues','Levy')) due,sum(amount) filter(where kind='Payment') paid from live group by member)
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
end $$;
revoke execute on function public.accountability(integer),public.record_distinction(uuid,text,text,date) from public,anon;
grant execute on function public.accountability(integer),public.record_distinction(uuid,text,text,date) to authenticated;
