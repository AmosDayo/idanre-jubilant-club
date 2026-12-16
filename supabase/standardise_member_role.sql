-- Rename the non-assignable membership role; preserve duties and historical audit records.
begin;
do $$
begin
 if exists(select 1 from club_ops.officers where office in ('Members*','Member*','Ordinary Member','Members','Member')) then raise exception 'Unexpected officer assignment to membership role'; end if;
 if exists(select 1 from club_ops.role_catalog where name='Member' and (assignable or permission_key<>'member')) then raise exception 'Conflicting Member role'; end if;
end $$;
insert into club_ops.role_catalog(name,permission_key,sort_order,assignable,created_at)
select 'Member',permission_key,sort_order,assignable,created_at from club_ops.role_catalog where name='Members*'
on conflict(name) do nothing;
update public.club_role_duties target set description=source.description,duties=source.duties,reports_to=source.reports_to,updated_at=source.updated_at
from public.club_role_duties source where target.role_name='Member' and source.role_name='Members*';
update public.club_role_duties set reports_to='Member' where lower(trim(reports_to)) in ('ordinary member','member*','members*','members');
delete from club_ops.role_catalog where name='Members*' and not assignable and permission_key='member';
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


commit;
