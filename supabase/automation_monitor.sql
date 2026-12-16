create table public.club_automation_runs (
 id uuid primary key default gen_random_uuid(),
 job text not null default 'daily-club' check(job='daily-club'),
 source text not null check(source in ('scheduler-reported','manual','unspecified')),
 started_at timestamptz not null default now(),
 finished_at timestamptz,
 status text not null default 'Running' check(status in ('Running','Success','Failed')),
 dues_created integer not null default 0 check(dues_created>=0),
 events_reminded integer not null default 0 check(events_reminded>=0),
 recipients integer not null default 0 check(recipients>=0),
 notifications_created integer check(notifications_created>=0),
 email_sent integer not null default 0 check(email_sent>=0),
 email_pending integer not null default 0 check(email_pending>=0),
 error_detail text not null default '' check(length(error_detail)<=500),
 check((status='Running' and finished_at is null) or (status<>'Running' and finished_at>=started_at))
);
alter table public.club_automation_runs enable row level security;
revoke all on public.club_automation_runs from public,anon,authenticated;
grant select on public.club_automation_runs to authenticated;
grant select,insert,update on public.club_automation_runs to service_role;
create policy automation_admin_read on public.club_automation_runs for select to authenticated using ((select public.is_admin()));
create index automation_runs_started_idx on public.club_automation_runs(started_at desc);
-- Count only rows inserted by the financial routine in its own transaction, not other concurrent jobs.
create or replace function public.club_daily_monitored() returns jsonb language plpgsql security invoker set search_path='' as $$
declare n integer; notification_count integer;
begin
 n:=public.club_daily();
 select count(*) into notification_count from public.notifications where xmin::text::bigint=(pg_current_xact_id()::text::bigint % 4294967296);
 return jsonb_build_object('dues_created',n,'notifications_created',notification_count);
end $$;
revoke all on function public.club_daily_monitored() from public,anon,authenticated;
grant execute on function public.club_daily_monitored() to service_role;
