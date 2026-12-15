-- Every active member can be selected for every office. Existing appointments
-- are transferred atomically so one person still holds at most one office.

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
revoke all on public.member_directory from public,anon,authenticated;
grant select on public.member_directory to authenticated;

create or replace function public.club_role_assign(p_role text, p_person uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_admin() or (auth.jwt()->>'aal') is distinct from 'aal2' then
    raise exception 'Verified administrator required';
  end if;
  perform from public.finance_control for update;
  if not exists (
    select from club_ops.role_catalog r
    where r.name = p_role and r.permission_key <> 'finance'
      and (r.assignable or exists (select from club_ops.officers o where o.office = r.name))
  ) then
    raise exception 'Choose a managed officer role';
  end if;
  if p_person is not null and not exists (
    select from public.profiles p where p.id = p_person and p.role = 'member'
      and p.membership_status in ('Active','Dues Paid')
  ) then
    raise exception 'Choose an active member';
  end if;
  if p_person is not null then
    delete from club_ops.officers where person = p_person;
    update public.finance_control set secretary = null where singleton is true and secretary = p_person;
    delete from club_ops.billing where owner_id = p_person;
  end if;
  delete from club_ops.officers where office = p_role;
  if p_person is not null then
    insert into club_ops.officers(office, person) values (p_role, p_person);
  end if;
  insert into club_ops.history(actor,action,subject)
    values(auth.uid(),'Office ' || p_role,coalesce(p_person::text,''));
  update public.finance_control set revision = revision + 1 where singleton = true;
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
