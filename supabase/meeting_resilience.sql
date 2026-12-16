create table public.club_meeting_jobs(
 id uuid primary key default gen_random_uuid(), meeting_id uuid not null references club_ops.cases(id) on delete cascade,
 requested_by uuid not null references public.profiles(id) on delete cascade,
 action text not null check(action in ('transcribe','minutes')), payload jsonb not null,
 request_key text not null, status text not null default 'queued' check(status in ('queued','running','complete','failed')),
 attempts integer not null default 0, next_attempt timestamptz not null default now(), lease_until timestamptz, lease_token uuid,
 result jsonb, created_at timestamptz not null default now(), finished_at timestamptz, unique(meeting_id,requested_by,request_key)
);
alter table public.club_meeting_jobs enable row level security;
revoke all on public.club_meeting_jobs from public,anon,authenticated;
grant select(id,meeting_id,action,status,result,attempts,created_at) on public.club_meeting_jobs to authenticated;
grant select,insert,update on public.club_meeting_jobs to service_role;
create policy meeting_job_read on public.club_meeting_jobs for select to authenticated using(public.club_meeting_document_allowed(meeting_id));
create index meeting_jobs_due on public.club_meeting_jobs(status,next_attempt);
create table public.club_processing_health(id boolean primary key default true check(id), failures integer not null default 0, blocked_until timestamptz, successes bigint not null default 0, failed_attempts bigint not null default 0);
insert into public.club_processing_health(id) values(true);
alter table public.club_processing_health enable row level security;
revoke all on public.club_processing_health from public,anon,authenticated;
grant select on public.club_processing_health to authenticated;
grant select,update on public.club_processing_health to service_role;
create policy processing_health_admin on public.club_processing_health for select to authenticated using(public.is_admin());
create function public.club_claim_meeting_job(p_id uuid default null) returns setof public.club_meeting_jobs language plpgsql security invoker set search_path='' as $$
begin
 perform pg_advisory_xact_lock(746331);
 if exists(select 1 from public.club_processing_health where blocked_until>now()) then return; end if;
 if exists(select 1 from public.club_meeting_jobs where status='running' and lease_until>now()) then return; end if;
 update public.club_meeting_jobs set status='failed',finished_at=now(),lease_token=null,lease_until=null,payload='{}' where status='running' and lease_until<=now() and attempts>=4;
 return query with pick as (select id from public.club_meeting_jobs where (p_id is null or id=p_id) and attempts<4 and ((status='queued' and next_attempt<=now()) or (status='running' and lease_until<=now())) order by next_attempt for update skip locked limit 1)
 update public.club_meeting_jobs j set status='running',attempts=j.attempts+1,lease_until=now()+interval '5 minutes',lease_token=gen_random_uuid() from pick where j.id=pick.id returning j.*;
end $$;
revoke all on function public.club_claim_meeting_job(uuid) from public,anon,authenticated;
grant execute on function public.club_claim_meeting_job(uuid) to service_role;
create function public.club_finish_meeting_job(p_id uuid,p_token uuid,p_result jsonb,p_retry boolean) returns boolean language plpgsql security invoker set search_path='' as $$
declare n integer; succeeded boolean:=p_result is not null;
begin
 perform pg_advisory_xact_lock(746331);
 update public.club_meeting_jobs set status=case when succeeded then 'complete' when p_retry and attempts<4 then 'queued' else 'failed' end,
 result=p_result, next_attempt=now()+make_interval(mins=>case attempts when 1 then 5 when 2 then 30 else 120 end),
 finished_at=case when succeeded or not p_retry or attempts>=4 then now() else null end,
 payload=case when succeeded or not p_retry or attempts>=4 then '{}'::jsonb else payload end,lease_until=null,lease_token=null
 where id=p_id and lease_token=p_token and status='running';
 get diagnostics n=row_count;if n=0 then return false;end if;
 if succeeded then update public.club_processing_health set failures=0,blocked_until=null,successes=successes+1 where id;
 elsif p_retry then update public.club_processing_health set failures=failures+1,failed_attempts=failed_attempts+1,blocked_until=case when failures+1>=3 then now()+interval '30 minutes' else blocked_until end where id;
 end if;return true;
end $$;
revoke all on function public.club_finish_meeting_job(uuid,uuid,jsonb,boolean) from public,anon,authenticated;
grant execute on function public.club_finish_meeting_job(uuid,uuid,jsonb,boolean) to service_role;
create function public.club_meeting_worker_allowed(p_user uuid) returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.profiles p join club_ops.officers o on o.person=p.id join club_ops.role_catalog r on r.name=o.office where p.id=p_user and p.membership_status in ('Active','Dues Paid') and r.permission_key in ('secretary','president'))
$$;
revoke all on function public.club_meeting_worker_allowed(uuid) from public,anon,authenticated;
grant execute on function public.club_meeting_worker_allowed(uuid) to service_role;
