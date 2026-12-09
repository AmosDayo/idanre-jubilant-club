-- Run in Supabase SQL Editor. Review the policies before production use.
create extension if not exists pgcrypto;

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null default '',
  email text not null default '',
  phone text,
  role text not null default 'member' check (role in ('member','admin')),
  membership_status text not null default 'Pending' check (membership_status in ('Active','Pending','Dues Paid','Suspended','Rejected')),
  join_date date not null default current_date,
  avatar_url text,
  created_at timestamptz not null default now()
);

-- Additive profile upgrades for projects that already have the initial schema.
alter table public.profiles
  add column if not exists membership_number text,
  add column if not exists bio text,
  add column if not exists occupation text,
  add column if not exists home_address text,
  add column if not exists date_of_birth date,
  add column if not exists gender text,
  add column if not exists marital_status text,
  add column if not exists nationality text,
  add column if not exists state_of_origin text,
  add column if not exists local_government text,
  add column if not exists emergency_contact_name text,
  add column if not exists emergency_contact_phone text,
  add column if not exists directory_visible boolean not null default true,
  add column if not exists share_avatar boolean not null default true,
  add column if not exists share_bio boolean not null default false,
  add column if not exists share_occupation boolean not null default false,
  add column if not exists share_join_date boolean not null default false,
  add column if not exists share_progress boolean not null default false,
  add column if not exists share_financial_activity boolean not null default false,
  add column if not exists email_notifications_enabled boolean not null default true;

alter table public.profiles drop constraint if exists profiles_membership_status_check;
alter table public.profiles add constraint profiles_membership_status_check
  check (membership_status in ('Active','Pending','Dues Paid','Suspended','Rejected'));

update public.profiles
set membership_number = 'IJC-' || upper(substr(replace(id::text, '-', ''), 1, 8))
where membership_number is null;

alter table public.profiles alter column membership_number
  set default 'IJC-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8));
create unique index if not exists profiles_membership_number_key
  on public.profiles(membership_number);

create table if not exists public.contributions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  title text not null,
  amount numeric(14,2) not null default 0 check (amount >= 0),
  status text not null default 'Pending' check (status in ('Paid','Pending','Overdue')),
  date date,
  receipt_ref text,
  created_at timestamptz not null default now()
);

alter table public.contributions drop constraint if exists contributions_status_check;
alter table public.contributions add constraint contributions_status_check
  check (status in ('Paid','Pending','Overdue'));

create table if not exists public.member_progress (
  id uuid primary key default gen_random_uuid(),
  member_id uuid not null references public.profiles(id) on delete cascade,
  entry_type text not null check (entry_type in (
    'annual_dues','event_levy','donation','attendance','meeting','project','community_service'
  )),
  title text not null,
  description text,
  amount numeric(14,2) check (amount is null or amount >= 0),
  status text not null default 'Recorded' check (status in (
    'Paid','Pending','Overdue','Completed','Recorded'
  )),
  occurred_on date not null default current_date,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);

alter table public.member_progress
  add column if not exists contribution_id uuid references public.contributions(id) on delete set null;

create table if not exists public.site_settings (
  id text primary key default 'main' check (id = 'main'),
  content jsonb not null default '{}'::jsonb,
  updated_by uuid references auth.users(id) on delete set null,
  updated_at timestamptz not null default now()
);

insert into public.site_settings (id, content)
values ('main', '{
  "heroTitle": "A shared heritage. A lasting legacy.",
  "heroTagline": "Unity • Progress • Service",
  "heroDescription": "Welcome to the digital home of Idanre Jubilant Club — where enduring friendships, community pride and collective purpose come together.",
  "heroImageUrl": "",
  "primaryCtaLabel": "Explore membership",
  "primaryCtaUrl": "/signup",
  "secondaryCtaLabel": "Discover our story",
  "secondaryCtaUrl": "#heritage",
  "aboutTitle": "Rooted in friendship. Guided by purpose.",
  "aboutText": "Idanre Jubilant Club brings people together through shared roots, mutual encouragement and a commitment to collective progress.",
  "aboutImageUrl": "",
  "announcement": "",
  "contactEmail": "",
  "socialLinks": {"facebook":"","x":"","instagram":"","whatsapp":"","linkedin":"","youtube":""},
  "executives": [],
  "executivesTitle": "Meet our executives",
  "quickLinks": [{"label":"Our Heritage","href":"#heritage"},{"label":"Our Values","href":"#values"},{"label":"Events","href":"#events"},{"label":"Gallery","href":"#gallery"}],
  "valuesTitle": "The values we share",
  "values": [{"title":"Unity & Fellowship","text":"A lasting bond built on friendship, shared heritage and mutual support."},{"title":"Service & Legacy","text":"Turning collective goodwill into meaningful impact for our community."},{"title":"Trust & Accountability","text":"A culture of transparency, responsibility and respect for every member."}],
  "impactTitle": "Stronger, together.",
  "impactText": "Many hands. One purpose.",
  "impactImageUrl": "",
  "eventsTitle": "Make room for what matters.",
  "eventsDescription": "Gatherings, community initiatives and shared moments keep our relationships strong.",
  "galleryTitle": "Moments worth sharing.",
  "galleryDescription": "A glimpse of the people, gatherings and community work that make our club special."
}'::jsonb)
on conflict (id) do nothing;

create table if not exists public.gallery_media (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  caption text not null default '',
  media_url text not null,
  media_type text not null check (media_type in ('image','video')),
  storage_path text not null,
  is_published boolean not null default true,
  created_by uuid references auth.users(id) on delete set null,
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

alter table public.events
  add column if not exists reminder_sent_at timestamptz,
  add column if not exists cancelled_at timestamptz;

-- Optional event registration table so RSVP is persisted, not just displayed.
create table if not exists public.event_rsvps (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  response text not null default 'Attending' check (response in ('Attending','Maybe','Declined')),
  created_at timestamptz not null default now(),
  unique(event_id,user_id)
);

create table if not exists public.event_attendance (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events(id) on delete cascade,
  member_id uuid not null references public.profiles(id) on delete cascade,
  checked_in_at timestamptz not null default now(),
  checked_in_by uuid references public.profiles(id) on delete set null,
  unique(event_id,member_id)
);

create table if not exists public.announcements (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  body text not null,
  published_at timestamptz not null default now(),
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);

create table if not exists public.club_resources (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  description text not null default '',
  category text not null default 'General',
  url text not null,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);

create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  type text not null check (type in ('event','event_update','event_reminder','event_cancelled','event_rsvp','announcement')),
  related_id uuid not null,
  title text not null,
  body text not null,
  href text not null,
  created_at timestamptz not null default now(),
  read_at timestamptz,
  email_sent_at timestamptz,
  unique(user_id,type,related_id)
);

alter table public.notifications drop constraint if exists notifications_type_check;
alter table public.notifications add constraint notifications_type_check
  check (type in ('event','event_update','event_reminder','event_cancelled','event_rsvp','announcement'));

create or replace function public.delete_club_content_notifications()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  if tg_table_name = 'events' then
    delete from public.notifications where related_id = old.id and type in ('event','event_update','event_reminder','event_cancelled');
  else
    delete from public.notifications where related_id = old.id and type = 'announcement';
  end if;
  return old;
end;
$$;

create or replace function public.delete_rsvp_change_notification()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  delete from public.notifications where related_id = old.id and type = 'event_rsvp';
  return old;
end;
$$;
drop trigger if exists delete_rsvp_change_notification on public.event_rsvps;
create trigger delete_rsvp_change_notification after delete on public.event_rsvps
for each row execute procedure public.delete_rsvp_change_notification();

drop trigger if exists delete_event_notifications on public.events;
create trigger delete_event_notifications after delete on public.events
for each row execute procedure public.delete_club_content_notifications();
drop trigger if exists delete_announcement_notifications on public.announcements;
create trigger delete_announcement_notifications after delete on public.announcements
for each row execute procedure public.delete_club_content_notifications();

create index if not exists profiles_full_name_idx on public.profiles(full_name);
create index if not exists contributions_user_date_idx on public.contributions(user_id, date desc);
create index if not exists pending_actions_user_due_date_idx on public.pending_actions(user_id, due_date);

create index if not exists event_rsvps_user_id_idx on public.event_rsvps(user_id);
create index if not exists event_attendance_event_id_idx on public.event_attendance(event_id);
create index if not exists member_progress_member_date_idx on public.member_progress(member_id, occurred_on desc);
create index if not exists gallery_media_published_date_idx on public.gallery_media(is_published, created_at desc);
create index if not exists events_event_date_idx on public.events(event_date);
create index if not exists announcements_published_at_idx on public.announcements(published_at desc);
create index if not exists club_resources_category_idx on public.club_resources(category, title);
create index if not exists notifications_user_created_idx on public.notifications(user_id, created_at desc);

create or replace view public.member_directory with (security_invoker = false) as
select
  p.id,
  p.full_name,
  case when p.share_avatar then p.avatar_url else null end as avatar_url,
  case when p.share_bio then p.bio else null end as bio,
  case when p.share_occupation then p.occupation else null end as occupation,
  case when p.share_join_date then p.join_date else null end as join_date,
  p.role,
  p.membership_status,
  case when p.share_financial_activity then (
    select coalesce(sum(contribution.amount), 0)
    from public.contributions contribution
    where contribution.user_id = p.id and contribution.status = 'Paid'
  ) else null end as recorded_payment,
  case when p.share_progress then (
    select count(*)
    from public.member_progress progress
    where progress.member_id = p.id
      and progress.entry_type in ('attendance','meeting','project','community_service')
  ) else null end as club_participation,
  greatest(1, extract(year from current_date)::integer - extract(year from p.join_date)::integer + 1) as years_in_club
from public.profiles p
where p.membership_status in ('Active','Dues Paid');

create or replace view public.member_shared_progress with (security_invoker = false) as
select
  progress.id,
  progress.member_id,
  progress.entry_type,
  progress.title,
  progress.description,
  progress.occurred_on
from public.member_progress progress
join public.profiles profile on profile.id = progress.member_id
where profile.membership_status in ('Active','Dues Paid')
  and profile.share_progress
  and progress.entry_type in ('attendance','meeting','project','community_service');

create or replace view public.member_shared_contributions with (security_invoker = false) as
select
  contribution.id,
  contribution.user_id as member_id,
  contribution.title,
  contribution.amount,
  contribution.status,
  coalesce(contribution.date, contribution.created_at::date) as date
from public.contributions contribution
join public.profiles profile on profile.id = contribution.user_id
where profile.membership_status in ('Active','Dues Paid')
  and profile.share_financial_activity;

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
    new.id := old.id;
    new.email := old.email;
    new.role := old.role;
    new.membership_status := old.membership_status;
    new.join_date := old.join_date;
    new.created_at := old.created_at;
    new.membership_number := old.membership_number;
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
  select coalesce((auth.jwt() ->> 'aal') = 'aal2', false) and exists (
    select 1 from public.profiles p
    where p.id = (select auth.uid()) and p.role = 'admin'
  );
$$;

create or replace function public.is_active_member()
returns boolean language sql stable security definer set search_path = ''
as $$
  select public.is_admin() or exists (
    select 1 from public.profiles p
    where p.id = (select auth.uid())
      and p.membership_status in ('Active','Dues Paid')
  );
$$;

create table if not exists public.admin_audit_log (
  id bigint generated always as identity primary key,
  actor_id uuid not null,
  actor_name text not null,
  action text not null,
  entity_type text not null,
  entity_id uuid,
  entity_label text,
  changed_fields text[] not null default '{}',
  created_at timestamptz not null default now()
);

create index if not exists admin_audit_log_created_at_idx
  on public.admin_audit_log(created_at desc);
create index if not exists admin_audit_log_entity_idx
  on public.admin_audit_log(entity_type, entity_id);
alter table public.admin_audit_log enable row level security;
drop policy if exists "admin_audit_log_select_admin" on public.admin_audit_log;
create policy "admin_audit_log_select_admin" on public.admin_audit_log
for select to authenticated using ((select public.is_admin()));
revoke all on public.admin_audit_log from anon, authenticated;
grant select on public.admin_audit_log to authenticated;
grant insert, select on public.admin_audit_log to service_role;
grant usage, select on sequence public.admin_audit_log_id_seq to service_role;

create or replace function public.audit_admin_table_change()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare
  old_row jsonb := '{}'::jsonb;
  new_row jsonb := '{}'::jsonb;
  current_row jsonb;
  changed text[];
  actor_name text;
begin
  if not public.is_admin() then
    if tg_op = 'DELETE' then return old; else return new; end if;
  end if;

  if tg_op <> 'INSERT' then old_row := to_jsonb(old); end if;
  if tg_op <> 'DELETE' then new_row := to_jsonb(new); end if;
  current_row := case when tg_op = 'DELETE' then old_row else new_row end;

  select coalesce(array_agg(item.key order by item.key), array[]::text[])
  into changed
  from jsonb_object_keys(current_row) as item(key)
  where tg_op <> 'UPDATE' or (old_row -> item.key) is distinct from (new_row -> item.key);

  select coalesce(nullif(p.full_name, ''), nullif(p.email, ''), 'Administrator')
  into actor_name
  from public.profiles p
  where p.id = auth.uid();

  insert into public.admin_audit_log (
    actor_id, actor_name, action, entity_type, entity_id, entity_label, changed_fields
  )
  values (
    auth.uid(),
    coalesce(actor_name, 'Administrator'),
    tg_op,
    initcap(replace(tg_table_name, '_', ' ')),
    case
      when current_row ->> 'id' ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
        then (current_row ->> 'id')::uuid
      else null
    end,
    case
      when tg_table_name = 'profiles' then coalesce(nullif(current_row ->> 'full_name', ''), current_row ->> 'id')
      when tg_table_name in ('events', 'announcements', 'club_resources', 'gallery_media')
        then coalesce(nullif(current_row ->> 'title', ''), current_row ->> 'id')
      else current_row ->> 'id'
    end,
    changed
  );

  if tg_op = 'DELETE' then return old; else return new; end if;
end;
$$;

create or replace function public.notify_admins_of_rsvp_change()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare
  event_title text;
  member_name text;
begin
  if tg_op = 'UPDATE' and old.response = new.response then
    return new;
  end if;

  select e.title into event_title from public.events e where e.id = new.event_id;
  select p.full_name into member_name from public.profiles p where p.id = new.user_id;

  insert into public.notifications (user_id, type, related_id, title, body, href)
  select
    p.id,
    'event_rsvp',
    new.id,
    'Event RSVP updated',
    coalesce(nullif(member_name, ''), 'A member') || ' responded "' || new.response || '" to ' || coalesce(event_title, 'a club event') || '.',
    '/admin/events'
  from public.profiles p
  where p.role = 'admin'
  on conflict (user_id, type, related_id) do update
  set title = excluded.title,
      body = excluded.body,
      href = excluded.href,
      read_at = null,
      created_at = now();

  return new;
end;
$$;
drop trigger if exists notify_admins_of_rsvp_change on public.event_rsvps;
create trigger notify_admins_of_rsvp_change after insert or update on public.event_rsvps
for each row execute procedure public.notify_admins_of_rsvp_change();

drop trigger if exists admin_audit_profiles on public.profiles;
create trigger admin_audit_profiles after insert or update or delete on public.profiles
for each row execute procedure public.audit_admin_table_change();
drop trigger if exists admin_audit_contributions on public.contributions;
create trigger admin_audit_contributions after insert or update or delete on public.contributions
for each row execute procedure public.audit_admin_table_change();
drop trigger if exists admin_audit_pending_actions on public.pending_actions;
create trigger admin_audit_pending_actions after insert or update or delete on public.pending_actions
for each row execute procedure public.audit_admin_table_change();
drop trigger if exists admin_audit_events on public.events;
create trigger admin_audit_events after insert or update or delete on public.events
for each row execute procedure public.audit_admin_table_change();
drop trigger if exists admin_audit_event_rsvps on public.event_rsvps;
create trigger admin_audit_event_rsvps after insert or update or delete on public.event_rsvps
for each row execute procedure public.audit_admin_table_change();
drop trigger if exists admin_audit_member_progress on public.member_progress;
create trigger admin_audit_member_progress after insert or update or delete on public.member_progress
for each row execute procedure public.audit_admin_table_change();
drop trigger if exists admin_audit_announcements on public.announcements;
create trigger admin_audit_announcements after insert or update or delete on public.announcements
for each row execute procedure public.audit_admin_table_change();
drop trigger if exists admin_audit_club_resources on public.club_resources;
create trigger admin_audit_club_resources after insert or update or delete on public.club_resources
for each row execute procedure public.audit_admin_table_change();
drop trigger if exists admin_audit_gallery_media on public.gallery_media;
create trigger admin_audit_gallery_media after insert or update or delete on public.gallery_media
for each row execute procedure public.audit_admin_table_change();
drop trigger if exists admin_audit_site_settings on public.site_settings;
create trigger admin_audit_site_settings after insert or update or delete on public.site_settings
for each row execute procedure public.audit_admin_table_change();
drop trigger if exists admin_audit_event_attendance on public.event_attendance;
create trigger admin_audit_event_attendance after insert or update or delete on public.event_attendance
for each row execute procedure public.audit_admin_table_change();

create or replace function public.mark_notifications_emailed(p_notification_ids uuid[])
returns integer language plpgsql security definer set search_path = ''
as $$
declare
  updated_count integer;
begin
  if auth.role() <> 'service_role' and not public.is_admin() then
    raise exception 'Administrator access required';
  end if;

  update public.notifications
  set email_sent_at = now()
  where id = any(coalesce(p_notification_ids, array[]::uuid[]));

  get diagnostics updated_count = row_count;
  return updated_count;
end;
$$;

create or replace function public.reset_club_notification(p_type text, p_related_id uuid, p_title text, p_body text, p_href text)
returns integer language plpgsql security definer set search_path = ''
as $$
declare
  updated_count integer;
begin
  if auth.role() <> 'service_role' and not public.is_admin() then
    raise exception 'Administrator access required';
  end if;

  update public.notifications
  set title = p_title, body = p_body, href = p_href, read_at = null, email_sent_at = null, created_at = now()
  where type = p_type and related_id = p_related_id;

  get diagnostics updated_count = row_count;
  return updated_count;
end;
$$;

create or replace function public.record_member_progress(
  p_member_id uuid,
  p_entry_type text,
  p_title text,
  p_description text,
  p_amount numeric,
  p_status text,
  p_occurred_on date
)
returns setof public.member_progress
language plpgsql
security definer
set search_path = ''
as $$
declare
  new_contribution_id uuid := null;
  new_entry public.member_progress;
  ledger_status text;
begin
  if not public.is_admin() then
    raise exception 'Administrator access required' using errcode = '42501';
  end if;

  if p_entry_type in ('annual_dues', 'event_levy', 'donation') then
    if p_amount is null then
      raise exception 'An amount is required for financial progress entries' using errcode = '22023';
    end if;

    ledger_status := case
      when p_status in ('Paid', 'Overdue') then p_status
      else 'Pending'
    end;

    insert into public.contributions (user_id, title, amount, status, date)
    values (p_member_id, p_title, p_amount, ledger_status, p_occurred_on)
    returning id into new_contribution_id;
  end if;

  insert into public.member_progress (
    member_id, entry_type, title, description, amount, status, occurred_on, created_by, contribution_id
  )
  values (
    p_member_id, p_entry_type, p_title, p_description, p_amount, p_status,
    p_occurred_on, auth.uid(), new_contribution_id
  )
  returning * into new_entry;

  return next new_entry;
  return;
end;
$$;

create or replace function public.update_member_progress_status(
  p_progress_id uuid,
  p_status text
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  linked_contribution_id uuid;
begin
  if not public.is_admin() then
    raise exception 'Administrator access required' using errcode = '42501';
  end if;

  update public.member_progress
  set status = p_status
  where id = p_progress_id
  returning contribution_id into linked_contribution_id;

  if not found then
    return false;
  end if;

  if linked_contribution_id is not null then
    update public.contributions
    set status = case
      when p_status in ('Paid', 'Overdue') then p_status
      else 'Pending'
    end
    where id = linked_contribution_id;
  end if;

  return true;
end;
$$;

revoke all on function public.record_member_progress(uuid, text, text, text, numeric, text, date) from public;
revoke all on function public.update_member_progress_status(uuid, text) from public;
grant execute on function public.record_member_progress(uuid, text, text, text, numeric, text, date) to authenticated;
grant execute on function public.update_member_progress_status(uuid, text) to authenticated;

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
revoke all on function public.mark_notifications_emailed(uuid[]) from public;
grant execute on function public.mark_notifications_emailed(uuid[]) to authenticated, service_role;
revoke all on function public.reset_club_notification(text, uuid, text, text, text) from public;
grant execute on function public.reset_club_notification(text, uuid, text, text, text) to authenticated, service_role;
revoke all on function public.delete_club_content_notifications() from public;

alter table public.profiles enable row level security;
alter table public.contributions enable row level security;
alter table public.pending_actions enable row level security;
alter table public.events enable row level security;
alter table public.event_rsvps enable row level security;
alter table public.event_attendance enable row level security;
revoke all on public.event_attendance from anon, authenticated;
alter table public.member_progress enable row level security;
alter table public.site_settings enable row level security;
alter table public.gallery_media enable row level security;
alter table public.announcements enable row level security;
alter table public.club_resources enable row level security;
alter table public.notifications enable row level security;

-- Private profile columns are available only to the member and club administrators.
drop policy if exists "profiles_select_own_or_admin" on public.profiles;
drop policy if exists "profiles_select_members" on public.profiles;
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

-- Direct contribution and receipt access is private; only the opt-in shared view exposes amounts.
drop policy if exists "contributions_select_own_or_admin" on public.contributions;
drop policy if exists "contributions_select_members" on public.contributions;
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
drop policy if exists "events_select_public" on public.events;
create policy "events_select_public" on public.events for select to anon, authenticated using (true);
drop policy if exists "events_admin_insert" on public.events;
create policy "events_admin_insert" on public.events for insert to authenticated with check ((select public.is_admin()));
drop policy if exists "events_admin_update" on public.events;
create policy "events_admin_update" on public.events for update to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));
drop policy if exists "events_admin_delete" on public.events;
create policy "events_admin_delete" on public.events for delete to authenticated using ((select public.is_admin()));

-- RSVP: each member manages only their own RSVP; admins can manage all.
drop policy if exists "rsvp_select_own_or_admin" on public.event_rsvps;
create policy "rsvp_select_own_or_admin" on public.event_rsvps for select to authenticated
using ((user_id = (select auth.uid()) and (select public.is_active_member())) or (select public.is_admin()));
drop policy if exists "rsvp_insert_own_or_admin" on public.event_rsvps;
create policy "rsvp_insert_own_or_admin" on public.event_rsvps for insert to authenticated
with check ((user_id = (select auth.uid()) and (select public.is_active_member())) or (select public.is_admin()));
drop policy if exists "rsvp_update_own_or_admin" on public.event_rsvps;
create policy "rsvp_update_own_or_admin" on public.event_rsvps for update to authenticated
using ((user_id = (select auth.uid()) and (select public.is_active_member())) or (select public.is_admin()))
with check ((user_id = (select auth.uid()) and (select public.is_active_member())) or (select public.is_admin()));
drop policy if exists "rsvp_delete_own_or_admin" on public.event_rsvps;
create policy "rsvp_delete_own_or_admin" on public.event_rsvps for delete to authenticated
using ((user_id = (select auth.uid()) and (select public.is_active_member())) or (select public.is_admin()));

drop policy if exists "event_attendance_admin_select" on public.event_attendance;
create policy "event_attendance_admin_select" on public.event_attendance for select to authenticated
using ((select public.is_admin()));
drop policy if exists "event_attendance_admin_insert" on public.event_attendance;
create policy "event_attendance_admin_insert" on public.event_attendance for insert to authenticated
with check ((select public.is_admin()));
drop policy if exists "event_attendance_admin_delete" on public.event_attendance;
create policy "event_attendance_admin_delete" on public.event_attendance for delete to authenticated
using ((select public.is_admin()));

drop policy if exists "member_progress_select_own_or_admin" on public.member_progress;
drop policy if exists "member_progress_select_members" on public.member_progress;
create policy "member_progress_select_own_or_admin" on public.member_progress
for select to authenticated
using (member_id = (select auth.uid()) or (select public.is_admin()));
drop policy if exists "member_progress_admin_insert" on public.member_progress;
create policy "member_progress_admin_insert" on public.member_progress
for insert to authenticated with check ((select public.is_admin()));
drop policy if exists "member_progress_admin_update" on public.member_progress;
create policy "member_progress_admin_update" on public.member_progress
for update to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));
drop policy if exists "member_progress_admin_delete" on public.member_progress;
create policy "member_progress_admin_delete" on public.member_progress
for delete to authenticated using ((select public.is_admin()));

drop policy if exists "site_settings_public_read" on public.site_settings;
create policy "site_settings_public_read" on public.site_settings for select to anon, authenticated using (true);
drop policy if exists "site_settings_admin_insert" on public.site_settings;
create policy "site_settings_admin_insert" on public.site_settings for insert to authenticated with check ((select public.is_admin()));
drop policy if exists "site_settings_admin_update" on public.site_settings;
create policy "site_settings_admin_update" on public.site_settings for update to authenticated
using ((select public.is_admin())) with check ((select public.is_admin()));

drop policy if exists "gallery_public_read" on public.gallery_media;
create policy "gallery_public_read" on public.gallery_media for select to anon, authenticated
using (is_published);
drop policy if exists "gallery_admin_read_unpublished" on public.gallery_media;
create policy "gallery_admin_read_unpublished" on public.gallery_media for select to authenticated
using ((select public.is_admin()));
drop policy if exists "gallery_admin_insert" on public.gallery_media;
create policy "gallery_admin_insert" on public.gallery_media for insert to authenticated with check ((select public.is_admin()));
drop policy if exists "gallery_admin_update" on public.gallery_media;
create policy "gallery_admin_update" on public.gallery_media for update to authenticated
using ((select public.is_admin())) with check ((select public.is_admin()));
drop policy if exists "gallery_admin_delete" on public.gallery_media;
create policy "gallery_admin_delete" on public.gallery_media for delete to authenticated using ((select public.is_admin()));

drop policy if exists "announcements_select_published" on public.announcements;
create policy "announcements_select_published" on public.announcements for select to authenticated
using (published_at <= now() and (select public.is_active_member()));
drop policy if exists "announcements_admin_insert" on public.announcements;
create policy "announcements_admin_insert" on public.announcements for insert to authenticated
with check ((select public.is_admin()));
drop policy if exists "announcements_admin_update" on public.announcements;
create policy "announcements_admin_update" on public.announcements for update to authenticated
using ((select public.is_admin())) with check ((select public.is_admin()));
drop policy if exists "announcements_admin_delete" on public.announcements;
create policy "announcements_admin_delete" on public.announcements for delete to authenticated
using ((select public.is_admin()));

drop policy if exists "club_resources_select_authenticated" on public.club_resources;
create policy "club_resources_select_authenticated" on public.club_resources for select to authenticated
using ((select public.is_active_member()));
drop policy if exists "club_resources_admin_insert" on public.club_resources;
create policy "club_resources_admin_insert" on public.club_resources for insert to authenticated
with check ((select public.is_admin()));
drop policy if exists "club_resources_admin_update" on public.club_resources;
create policy "club_resources_admin_update" on public.club_resources for update to authenticated
using ((select public.is_admin())) with check ((select public.is_admin()));
drop policy if exists "club_resources_admin_delete" on public.club_resources;
create policy "club_resources_admin_delete" on public.club_resources for delete to authenticated
using ((select public.is_admin()));

drop policy if exists "notifications_select_own_or_admin" on public.notifications;
create policy "notifications_select_own_or_admin" on public.notifications for select to authenticated
using (user_id = (select auth.uid()) or (select public.is_admin()));
drop policy if exists "notifications_insert_admin" on public.notifications;
create policy "notifications_insert_admin" on public.notifications for insert to authenticated
with check ((select public.is_admin()));
drop policy if exists "notifications_update_own_read_at" on public.notifications;
create policy "notifications_update_own_read_at" on public.notifications for update to authenticated
using (user_id = (select auth.uid()) or (select public.is_admin()))
with check (user_id = (select auth.uid()) or (select public.is_admin()));

-- Public media is viewable without a session; only club admins may write to the bucket.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'club-media', 'club-media', true, 104857600,
  array['image/jpeg','image/png','image/webp','image/avif','video/mp4','video/webm','video/quicktime']
)
on conflict (id) do update set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('member-avatars', 'member-avatars', false, 5242880, array['image/jpeg','image/png','image/webp','image/avif'])
on conflict (id) do update set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "club_media_public_read" on storage.objects;
create policy "club_media_public_read" on storage.objects for select to anon, authenticated
using (bucket_id = 'club-media');
drop policy if exists "club_media_admin_insert" on storage.objects;
create policy "club_media_admin_insert" on storage.objects for insert to authenticated
with check (bucket_id = 'club-media' and (select public.is_admin()));
drop policy if exists "club_media_admin_update" on storage.objects;
create policy "club_media_admin_update" on storage.objects for update to authenticated
using (bucket_id = 'club-media' and (select public.is_admin()))
with check (bucket_id = 'club-media' and (select public.is_admin()));
drop policy if exists "club_media_admin_delete" on storage.objects;
create policy "club_media_admin_delete" on storage.objects for delete to authenticated
using (bucket_id = 'club-media' and (select public.is_admin()));
drop policy if exists "member_avatar_owner_insert" on storage.objects;
create policy "member_avatar_owner_insert" on storage.objects for insert to authenticated
with check (bucket_id = 'member-avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);
drop policy if exists "member_avatar_owner_update" on storage.objects;
create policy "member_avatar_owner_update" on storage.objects for update to authenticated
using (bucket_id = 'member-avatars' and (storage.foldername(name))[1] = (select auth.uid())::text)
with check (bucket_id = 'member-avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);
drop policy if exists "member_avatar_owner_delete" on storage.objects;
create policy "member_avatar_owner_delete" on storage.objects for delete to authenticated
using (bucket_id = 'member-avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);
drop policy if exists "member_avatar_select_owner_admin_or_shared" on storage.objects;
create policy "member_avatar_select_owner_admin_or_shared" on storage.objects for select to authenticated
using (
  bucket_id = 'member-avatars'
  and (
    (storage.foldername(name))[1] = (select auth.uid())::text
    or (select public.is_admin())
    or exists (
      select 1 from public.member_directory directory
      where directory.id::text = (storage.foldername(name))[1]
        and directory.avatar_url is not null
    )
  )
);

grant usage on schema public to anon, authenticated;
grant select on public.site_settings, public.gallery_media to anon;
grant select, update, insert on public.profiles to authenticated;
grant select, update, insert, delete on public.contributions to authenticated;
grant select, update, insert, delete on public.pending_actions to authenticated;
grant select, update, insert, delete on public.events to authenticated;
grant select, update, insert, delete on public.event_rsvps to authenticated;
grant select, insert, delete on public.event_attendance to authenticated;
grant select, insert, update, delete on public.member_progress to authenticated;
grant select, insert, update on public.site_settings to authenticated;
grant select, insert, update, delete on public.gallery_media to authenticated;
grant select, insert, update, delete on public.announcements to authenticated;
grant select, insert, update, delete on public.club_resources to authenticated;
grant select, insert on public.notifications to authenticated;
grant update (read_at) on public.notifications to authenticated;
grant select on public.member_directory, public.member_shared_progress, public.member_shared_contributions to authenticated;
revoke delete on public.profiles from authenticated;
grant select on public.events to anon;

do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'notifications'
  ) then
    alter publication supabase_realtime add table public.notifications;
  end if;
end;
$$;
