-- Role responsibilities are governance metadata, not access grants.
create table if not exists public.club_role_duties (
 role_name text primary key references club_ops.role_catalog(name) on delete cascade,
 description text not null check(length(btrim(description)) between 3 and 500),
 duties text not null check(length(btrim(duties)) between 3 and 3000),
 reports_to text not null default '' check(length(reports_to)<=150),
 updated_at timestamptz not null default now()
);
alter table public.club_role_duties enable row level security;
revoke all on public.club_role_duties from public,anon,authenticated;
grant select on public.club_role_duties to authenticated;
create policy role_duties_read on public.club_role_duties for select to authenticated using ((select public.is_admin()) or (select public.is_active_member()));
insert into public.club_role_duties(role_name,description,duties,reports_to) values
('Members*','Participate responsibly in club life.','Attend meetings and activities; Fulfil dues and levies; Respect the constitution and fellow members','Club leadership'),
('President','Provide strategic leadership and governance.','Chair meetings; Oversee implementation of resolutions; Coordinate officers; Review eligible expense approvals','General assembly'),
('Vice President','Support the President and continuity of leadership.','Deputise when authorised; Coordinate assigned initiatives; Monitor follow-up on resolutions','President'),
('Immediate Past President','Support continuity and institutional knowledge.','Advise current leadership; Mentor officers; Support transition and governance reviews','General assembly'),
('Secretary','Maintain official club records and correspondence.','Prepare meeting minutes; Coordinate notices and correspondence; Maintain resolutions and official records','President'),
('Financial Secretary','Maintain accurate and reconciled financial records.','Record authorised financial transactions; Manage dues and levies; Reconcile accounts; Prepare financial reports','Executive committee'),
('Social/ Welfare Director','Coordinate social activities and member welfare.','Organise social programmes; Review welfare requests; Coordinate member support; Report welfare activities','Executive committee'),
('PRO','Coordinate club communications and public relations.','Prepare approved publicity; Coordinate public communications; Support community engagement; Protect confidential information','President'),
('Chief Whip','Promote orderly proceedings and adherence to club rules.','Support meeting discipline; Encourage attendance and compliance; Report procedural concerns through approved channels','President'),
('Treasurer','Oversee custody and authorised disbursement of funds.','Monitor fund custody; Review eligible disbursements; Support reconciliation; Report treasury position','Executive committee'),
('Auditor','Provide independent financial and compliance review.','Review financial records; Assess controls; Report audit findings; Review eligible expense approvals independently','General assembly'),
('General Secretary','Coordinate official records and club administration.','Prepare minutes and notices; Maintain correspondence and resolutions; Coordinate meetings and approved initiatives','President'),
('Welfare Officer','Coordinate member welfare support.','Review welfare requests; Coordinate approved support; Maintain welfare activity records; Escalate unresolved cases','Executive committee')
on conflict(role_name) do nothing;
insert into public.club_role_duties(role_name,description,duties,reports_to)
select name,'Support approved club activities.','Carry out assigned responsibilities; Follow club rules and report progress','Executive committee' from club_ops.role_catalog on conflict(role_name) do nothing;
create table if not exists public.club_role_duty_history(
 id bigint generated always as identity primary key,
 role_name text not null,
 actor uuid,
 previous jsonb,
 current_value jsonb not null,
 changed_at timestamptz not null default now()
);
alter table public.club_role_duty_history enable row level security;
revoke all on public.club_role_duty_history from public,anon,authenticated;
grant select on public.club_role_duty_history to authenticated;
create policy role_duty_history_admin on public.club_role_duty_history for select to authenticated using ((select public.is_admin()));
create or replace function public.club_role_save_duties(p_name text,p_description text,p_duties text,p_reports_to text,p_create boolean default false)
returns void language plpgsql security definer set search_path='' as $$
declare n text:=btrim(coalesce(p_name,'')); before_value jsonb; after_value jsonb;
begin
 if auth.uid() is null or not public.is_admin() then raise exception 'Verified administrator required'; end if;
 if length(btrim(coalesce(p_description,''))) not between 3 and 500 or length(btrim(coalesce(p_duties,''))) not between 3 and 3000 or length(coalesce(p_reports_to,''))>150 then raise exception 'Provide a description and duties within the allowed limits'; end if;
 if p_create then perform public.club_role_add(n); end if;
 if not exists(select 1 from club_ops.role_catalog where name=n) then raise exception 'Unknown club role'; end if;
 select to_jsonb(d) into before_value from public.club_role_duties d where role_name=n for update;
 insert into public.club_role_duties(role_name,description,duties,reports_to) values(n,btrim(p_description),btrim(p_duties),btrim(coalesce(p_reports_to,'')))
 on conflict(role_name) do update set description=excluded.description,duties=excluded.duties,reports_to=excluded.reports_to,updated_at=now()
 returning to_jsonb(club_role_duties) into after_value;
 insert into public.club_role_duty_history(role_name,actor,previous,current_value) values(n,auth.uid(),before_value,after_value);
end $$;
revoke all on function public.club_role_save_duties(text,text,text,text,boolean) from public,anon,authenticated;
grant execute on function public.club_role_save_duties(text,text,text,text,boolean) to authenticated;
-- Ensure legacy role creation also receives a default duty record.
create or replace function club_ops.seed_role_duties() returns trigger language plpgsql security definer set search_path='' as $$
begin
 insert into public.club_role_duties(role_name,description,duties,reports_to) values(new.name,'Support approved club activities.','Carry out assigned responsibilities; Follow club rules and report progress','Executive committee') on conflict(role_name) do nothing;
 return new;
end $$;
revoke all on function club_ops.seed_role_duties() from public,anon,authenticated;
create trigger seed_role_duties after insert on club_ops.role_catalog for each row execute function club_ops.seed_role_duties();
