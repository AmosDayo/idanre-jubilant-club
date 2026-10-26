-- Run in Supabase SQL Editor. Review the policies before production use.
create extension if not exists pgcrypto;

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null default '',
  email text not null default '',
  phone text,
  role text not null default 'member' check (role in ('member','admin')),
  membership_status text not null default 'Pending' check (membership_status in ('Active','Pending','Suspended')),
  join_date date not null default current_date,
  avatar_url text,
  created_at timestamptz not null default now()
);

create table if not exists public.contributions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  title text not null,
  amount numeric(14,2) not null default 0 check (amount >= 0),
  status text not null default 'Pending' check (status in ('Paid','Pending')),
  date date,
  receipt_ref text,
  created_at timestamptz not null default now()
);

create table if not exists public.pending_actions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  task_description text not null,
  due_date date,
  status text not null default 'Pending' check (status in ('Pending','Completed')),
  created_at timestamptz not null default now()
);

create table if not exists public.events (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  description text,
  event_date timestamptz not null,
  venue text,
  category text,
  created_at timestamptz not null default now()
);

-- Optional event registration table so RSVP is persisted, not just displayed.
create table if not exists public.event_rsvps (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  response text not null default 'Attending' check (response in ('Attending','Maybe','Declined')),
  created_at timestamptz not null default now(),
  unique(event_id,user_id)
);

create index if not exists profiles_full_name_idx on public.profiles(full_name);
create index if not exists contributions_user_date_idx on public.contributions(user_id, date desc);
create index if not exists pending_actions_user_due_date_idx on public.pending_actions(user_id, due_date);
create index if not exists events_event_date_idx on public.events(event_date);
create index if not exists event_rsvps_user_id_idx on public.event_rsvps(user_id);

-- Create profile row on Auth signup. Role is deliberately fixed to member here.
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  insert into public.profiles (id, full_name, email, phone, role, membership_status)
  values (
    new.id,
    coalesce(new.raw_user_meta_data ->> 'full_name',''),
    coalesce(new.email,''),
    new.raw_user_meta_data ->> 'phone',
    'member',
    'Pending'
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
for each row execute procedure public.handle_new_user();

-- Protect privileged profile fields from self-service edits.
create or replace function public.protect_profile_privileges()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  if auth.uid() is not null and not public.is_admin() then
    new.email := old.email;
    new.role := old.role;
    new.membership_status := old.membership_status;
    new.join_date := old.join_date;
    new.created_at := old.created_at;
  end if;
  return new;
end;
$$;

drop trigger if exists protect_profile_privileges_trigger on public.profiles;
create trigger protect_profile_privileges_trigger
before update on public.profiles
for each row execute procedure public.protect_profile_privileges();

-- Security-definer helper avoids recursive profile RLS lookups.
create or replace function public.is_admin()
returns boolean language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.profiles p
    where p.id = (select auth.uid()) and p.role = 'admin'
  );
$$;

-- Members may complete their own action items but cannot rewrite the assigned task.
create or replace function public.protect_action_fields()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  if auth.uid() is not null and not public.is_admin() then
    new.id := old.id;
    new.user_id := old.user_id;
    new.task_description := old.task_description;
    new.due_date := old.due_date;
    new.created_at := old.created_at;
  end if;
  return new;
end;
$$;

drop trigger if exists protect_action_fields_trigger on public.pending_actions;
create trigger protect_action_fields_trigger
before update on public.pending_actions
for each row execute procedure public.protect_action_fields();

revoke all on function public.is_admin() from public;
grant execute on function public.is_admin() to authenticated;
revoke all on function public.protect_action_fields() from public;

alter table public.profiles enable row level security;
alter table public.contributions enable row level security;
alter table public.pending_actions enable row level security;
alter table public.events enable row level security;
alter table public.event_rsvps enable row level security;

-- Profiles: member reads/updates own row; admin full access.
drop policy if exists "profiles_select_own_or_admin" on public.profiles;
create policy "profiles_select_own_or_admin" on public.profiles
for select to authenticated using (id = (select auth.uid()) or (select public.is_admin()));
drop policy if exists "profiles_update_own_or_admin" on public.profiles;
create policy "profiles_update_own_or_admin" on public.profiles
for update to authenticated using (id = (select auth.uid()) or (select public.is_admin()))
with check (
  (id = (select auth.uid()) and role = 'member')
  or (select public.is_admin())
);
drop policy if exists "profiles_insert_admin_only" on public.profiles;
create policy "profiles_insert_admin_only" on public.profiles
for insert to authenticated with check ((select public.is_admin()));
drop policy if exists "profiles_delete_admin_only" on public.profiles;

-- Contributions: members see own; admin has full access.
drop policy if exists "contributions_select_own_or_admin" on public.contributions;
create policy "contributions_select_own_or_admin" on public.contributions for select to authenticated
using (user_id = (select auth.uid()) or (select public.is_admin()));
drop policy if exists "contributions_insert_admin_only" on public.contributions;
create policy "contributions_insert_admin_only" on public.contributions for insert to authenticated
with check ((select public.is_admin()));
drop policy if exists "contributions_update_admin_only" on public.contributions;
create policy "contributions_update_admin_only" on public.contributions for update to authenticated
using ((select public.is_admin())) with check ((select public.is_admin()));
drop policy if exists "contributions_delete_admin_only" on public.contributions;
create policy "contributions_delete_admin_only" on public.contributions for delete to authenticated
using ((select public.is_admin()));

-- Actions: member reads and may mark own actions complete; admin full access.
drop policy if exists "actions_select_own_or_admin" on public.pending_actions;
create policy "actions_select_own_or_admin" on public.pending_actions for select to authenticated
using (user_id = (select auth.uid()) or (select public.is_admin()));
drop policy if exists "actions_update_own_or_admin" on public.pending_actions;
create policy "actions_update_own_or_admin" on public.pending_actions for update to authenticated
using (user_id = (select auth.uid()) or (select public.is_admin()))
with check (
  (user_id = (select auth.uid()) and status in ('Pending','Completed'))
  or (select public.is_admin())
);
drop policy if exists "actions_insert_admin_only" on public.pending_actions;
create policy "actions_insert_admin_only" on public.pending_actions for insert to authenticated
with check ((select public.is_admin()));
drop policy if exists "actions_delete_admin_only" on public.pending_actions;
create policy "actions_delete_admin_only" on public.pending_actions for delete to authenticated
using ((select public.is_admin()));

-- Events are public-to-authenticated members; only admins manage the schedule.
drop policy if exists "events_select_authenticated" on public.events;
create policy "events_select_authenticated" on public.events for select to authenticated using (true);
drop policy if exists "events_admin_insert" on public.events;
create policy "events_admin_insert" on public.events for insert to authenticated with check ((select public.is_admin()));
drop policy if exists "events_admin_update" on public.events;
create policy "events_admin_update" on public.events for update to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));
drop policy if exists "events_admin_delete" on public.events;
create policy "events_admin_delete" on public.events for delete to authenticated using ((select public.is_admin()));

-- RSVP: each member manages only their own RSVP; admins can manage all.
drop policy if exists "rsvp_select_own_or_admin" on public.event_rsvps;
create policy "rsvp_select_own_or_admin" on public.event_rsvps for select to authenticated
using (user_id = (select auth.uid()) or (select public.is_admin()));
drop policy if exists "rsvp_insert_own_or_admin" on public.event_rsvps;
create policy "rsvp_insert_own_or_admin" on public.event_rsvps for insert to authenticated
with check (user_id = (select auth.uid()) or (select public.is_admin()));
drop policy if exists "rsvp_update_own_or_admin" on public.event_rsvps;
create policy "rsvp_update_own_or_admin" on public.event_rsvps for update to authenticated
using (user_id = (select auth.uid()) or (select public.is_admin()))
with check (user_id = (select auth.uid()) or (select public.is_admin()));
drop policy if exists "rsvp_delete_own_or_admin" on public.event_rsvps;
create policy "rsvp_delete_own_or_admin" on public.event_rsvps for delete to authenticated
using (user_id = (select auth.uid()) or (select public.is_admin()));

grant usage on schema public to authenticated;
revoke delete on public.profiles from authenticated;
grant select, update, insert on public.profiles to authenticated;
grant select, update, insert, delete on public.contributions to authenticated;
grant select, update, insert, delete on public.pending_actions to authenticated;
grant select, update, insert, delete on public.events to authenticated;
grant select, update, insert, delete on public.event_rsvps to authenticated;
