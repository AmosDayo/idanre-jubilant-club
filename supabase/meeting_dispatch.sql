-- Install after the protected production endpoint is deployed. The schedule starts
-- disabled until its HTTP wake-up probe is confirmed. The net schema is
-- managed by Supabase; the HTTP queue carries no secret or job identifier.
create extension if not exists pg_net with schema extensions;
revoke usage on schema net from public,anon,authenticated;
revoke all on all tables in schema net from public,anon,authenticated;
create table club_ops.meeting_dispatch_ticket(
 token uuid primary key default gen_random_uuid(),
 job_id uuid references public.club_meeting_jobs(id) on delete cascade,
 expires_at timestamptz not null default now()+interval '90 seconds'
);
alter table club_ops.meeting_dispatch_ticket enable row level security;
revoke all on club_ops.meeting_dispatch_ticket from public,anon,authenticated,service_role;
create table club_ops.meeting_dispatch_control(
 singleton boolean primary key default true check(singleton),enabled boolean not null default false
);
insert into club_ops.meeting_dispatch_control(singleton,enabled) values(true,false);
alter table club_ops.meeting_dispatch_control enable row level security;
revoke all on club_ops.meeting_dispatch_control from public,anon,authenticated,service_role;
create function public.club_consume_meeting_dispatch() returns table(job_id uuid)
language sql security definer set search_path='' as $$
 delete from club_ops.meeting_dispatch_ticket t
 where t.token=(select q.token from club_ops.meeting_dispatch_ticket q
 where q.expires_at>now() and (q.job_id is null or exists(select 1 from club_ops.meeting_dispatch_control where singleton and enabled))
 order by q.expires_at limit 1 for update skip locked) returning t.job_id
$$;
revoke all on function public.club_consume_meeting_dispatch() from public,anon,authenticated;
grant execute on function public.club_consume_meeting_dispatch() to service_role;
create function club_ops.dispatch_due_meeting() returns bigint
language plpgsql security definer set search_path='' as $$
declare selected_job uuid; request_id bigint;
begin
 if not exists(select 1 from club_ops.meeting_dispatch_control where singleton and enabled) then return null;end if;
 if not pg_try_advisory_xact_lock(746332) then return null;end if;
 delete from club_ops.meeting_dispatch_ticket where expires_at<=now();
 if exists(select 1 from club_ops.meeting_dispatch_ticket) or exists(select 1 from public.club_processing_health where blocked_until>now()) or exists(select 1 from public.club_meeting_jobs where status='running' and lease_until>now()) then return null;end if;
 select j.id into selected_job from public.club_meeting_jobs j where j.attempts<4 and ((j.status='queued' and j.next_attempt<=now()) or (j.status='running' and j.lease_until<=now())) order by j.next_attempt,j.created_at limit 1;
 if selected_job is null then return null;end if;
 insert into club_ops.meeting_dispatch_ticket(job_id) values(selected_job);
 select net.http_post(url:='https://idanrejubilantclub.vercel.app/api/meetings/dispatch',body:='{}'::jsonb,headers:=jsonb_build_object('Content-Type','application/json','x-ijc-meeting-wakeup','1'),timeout_milliseconds:=58000) into request_id;
 return request_id;
end $$;
revoke all on function club_ops.dispatch_due_meeting() from public,anon,authenticated,service_role;
select cron.schedule('club-meeting-processing','*/2 * * * *','select club_ops.dispatch_due_meeting();');
