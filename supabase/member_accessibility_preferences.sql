-- Account preferences only; no financial or authorization fields.
create table public.member_accessibility_preferences(
 member uuid primary key references auth.users(id) on delete cascade,
 preferences jsonb not null check(jsonb_typeof(preferences)='object' and octet_length(preferences::text)<=1024),
 updated_at timestamptz not null default now()
);
alter table public.member_accessibility_preferences enable row level security;
revoke all on public.member_accessibility_preferences from public,anon,authenticated;
grant select,insert,update on public.member_accessibility_preferences to authenticated;
create policy accessibility_select on public.member_accessibility_preferences for select to authenticated using ((select auth.uid())=member);
create policy accessibility_insert on public.member_accessibility_preferences for insert to authenticated with check ((select auth.uid())=member);
create policy accessibility_update on public.member_accessibility_preferences for update to authenticated using ((select auth.uid())=member) with check ((select auth.uid())=member);
