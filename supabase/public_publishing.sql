-- Public editorial content is separate from internal announcements and operational records.
create table if not exists public.club_public_stories (
 id uuid primary key default gen_random_uuid(),
 kind text not null check(kind in ('News','Project')),
 title text not null check(length(btrim(title)) between 3 and 150),
 category text not null default '' check(length(category)<=60),
 summary text not null check(length(btrim(summary)) between 3 and 500),
 body text not null default '' check(length(body)<=12000),
 image_url text not null default '' check(length(image_url)<=1000 and (image_url='' or image_url ~ '^https://[^[:space:]]+$')),
 project_status text not null default '' check(project_status in ('','Planned','Ongoing','Completed')),
 published_at timestamptz,
 updated_at timestamptz not null default now()
);
alter table public.club_public_stories enable row level security;
revoke all on public.club_public_stories from public,anon,authenticated;
grant select on public.club_public_stories to anon,authenticated;
grant insert,update,delete on public.club_public_stories to authenticated;
create policy public_stories_read on public.club_public_stories for select to anon,authenticated using (published_at is not null and published_at<=now());
create policy public_stories_admin_read on public.club_public_stories for select to authenticated using ((select public.is_admin()));
create policy public_stories_admin_insert on public.club_public_stories for insert to authenticated with check ((select public.is_admin()));
create policy public_stories_admin_update on public.club_public_stories for update to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));
create policy public_stories_admin_delete on public.club_public_stories for delete to authenticated using ((select public.is_admin()));
create index club_public_stories_published_idx on public.club_public_stories(kind,published_at desc);
-- Approval is specific to the person and office. A reassignment invalidates the public profile.
create table if not exists public.club_public_officers (
 office text primary key references club_ops.role_catalog(name) on delete cascade,
 person uuid not null references public.profiles(id) on delete cascade,
 display_name text not null check(length(btrim(display_name)) between 1 and 120),
 bio text not null default '' check(length(bio)<=1000),
 image_url text not null default '' check(length(image_url)<=1000 and (image_url='' or image_url ~ '^https://[^[:space:]]+$')),
 approved_at timestamptz not null default now()
);
alter table public.club_public_officers enable row level security;
revoke all on public.club_public_officers from public,anon,authenticated;
grant select,insert,update,delete on public.club_public_officers to authenticated;
create policy public_officers_admin on public.club_public_officers for all to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));
-- Explicit projection of approved public fields only, never member IDs or private profile attributes.
create or replace function public.club_published_leadership() returns jsonb
language sql stable security definer set search_path='' as $$
 select coalesce(jsonb_agg(jsonb_build_object('name',a.display_name,'title',a.office,'bio',a.bio,'imageUrl',a.image_url) order by r.sort_order,a.office),'[]'::jsonb)
 from public.club_public_officers a
 join club_ops.role_catalog r on r.name=a.office
 join public.profiles p on p.id=a.person and p.membership_status in ('Active','Dues Paid')
 where (a.office='Financial Secretary' and exists(select 1 from public.finance_control c where c.singleton and c.secretary=a.person))
 or (a.office<>'Financial Secretary' and exists(select 1 from club_ops.officers o where o.office=a.office and o.person=a.person));
$$;
revoke all on function public.club_published_leadership() from public,anon,authenticated;
grant execute on function public.club_published_leadership() to anon,authenticated;
-- Revoke approval on transfer, so reappointment requires fresh consent/approval.
create or replace function club_ops.clear_public_officer_approval() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if tg_table_name='officers' then
   if tg_op='DELETE' then delete from public.club_public_officers where office=old.office and person=old.person; return old; end if;
   if old.office is distinct from new.office or old.person is distinct from new.person then delete from public.club_public_officers where office=old.office and person=old.person; end if;
 elsif tg_table_name='finance_control' then
   if old.secretary is distinct from new.secretary then delete from public.club_public_officers where office='Financial Secretary'; end if;
 elsif tg_table_name='profiles' then
   if new.membership_status not in ('Active','Dues Paid') or new.membership_status is null then delete from public.club_public_officers where person=new.id; end if;
 end if;
 return new;
end $$;
revoke all on function club_ops.clear_public_officer_approval() from public,anon,authenticated;
create trigger clear_public_officer_transfer after update or delete on club_ops.officers for each row execute function club_ops.clear_public_officer_approval();
create trigger clear_public_secretary_transfer after update of secretary on public.finance_control for each row execute function club_ops.clear_public_officer_approval();
create trigger clear_public_officer_membership after update of membership_status on public.profiles for each row execute function club_ops.clear_public_officer_approval();
-- Existing manually published profiles are migrated only on an unambiguous current role/name match.
insert into public.club_public_officers(office,person,display_name,bio,image_url)
select distinct on (o.office) o.office,o.person,p.full_name,left(coalesce(x->>'bio',''),1000),
 case when coalesce(x->>'imageUrl','') ~ '^https://[^[:space:]]+$' then left(x->>'imageUrl',1000) else '' end
from (select office,person from club_ops.officers union all select 'Financial Secretary',secretary from public.finance_control where secretary is not null) o
join public.profiles p on p.id=o.person and p.membership_status in ('Active','Dues Paid')
join club_ops.role_catalog r on r.name=o.office
cross join public.site_settings s
cross join lateral jsonb_array_elements(case when jsonb_typeof(s.content->'executives')='array' then s.content->'executives' else '[]'::jsonb end) x
where s.id='main' and lower(btrim(x->>'name'))=lower(btrim(p.full_name)) and lower(btrim(x->>'title'))=lower(btrim(o.office)) and length(btrim(p.full_name)) between 1 and 120
order by o.office,o.person
on conflict(office) do nothing;
