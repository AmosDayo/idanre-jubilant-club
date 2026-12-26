
create table public.club_meeting_batches(
 id uuid primary key default gen_random_uuid(),
 meeting_id uuid not null references club_ops.cases(id) on delete cascade,
 requested_by uuid not null references public.profiles(id) on delete cascade,
 kind text not null check(kind in ('translate','transcribe','minutes')),
 request_key text not null,
 options jsonb not null default '{}',
 total integer not null check(total between 1 and 80),
 done integer not null default 0,
 status text not null default 'queued' check(status in ('queued','complete','failed')),
 result jsonb,
 created_at timestamptz not null default now(),
 unique(meeting_id,requested_by,request_key)
);
alter table public.club_meeting_batches enable row level security;
revoke all on public.club_meeting_batches from public,anon,authenticated;
grant select(id,meeting_id,kind,total,done,status,result,created_at) on public.club_meeting_batches to authenticated;
grant select,insert,update on public.club_meeting_batches to service_role;
create policy meeting_batches_read on public.club_meeting_batches for select to authenticated using(public.club_meeting_document_allowed(meeting_id));
alter table public.club_meeting_jobs add column batch_id uuid references public.club_meeting_batches(id) on delete cascade, add column part_index integer;
create unique index meeting_job_batch_part on public.club_meeting_jobs(batch_id,part_index) where batch_id is not null;
grant select(batch_id) on public.club_meeting_jobs to authenticated;
create function public.club_enqueue_meeting_batch(p_meeting uuid,p_user uuid,p_kind text,p_key text,p_parts jsonb,p_options jsonb) returns uuid language plpgsql security invoker set search_path='' as $$
declare b uuid; n integer; part jsonb; i integer:=0;
begin
 if p_kind not in ('translate','transcribe','minutes') or jsonb_typeof(p_parts)<>'array' then raise exception 'Invalid batch';end if;
 n:=jsonb_array_length(p_parts);
 if n not between 1 and 80 or length(p_key)>150 then raise exception 'Invalid batch size';end if;
 insert into public.club_meeting_batches(meeting_id,requested_by,kind,request_key,options,total)
 values(p_meeting,p_user,p_kind,p_key,coalesce(p_options,'{}'),n)
 on conflict(meeting_id,requested_by,request_key) do nothing returning id into b;
 if b is null then select id into b from public.club_meeting_batches where meeting_id=p_meeting and requested_by=p_user and request_key=p_key;return b;end if;
 for part in select value from jsonb_array_elements(p_parts) loop
  insert into public.club_meeting_jobs(meeting_id,requested_by,action,payload,request_key,batch_id,part_index)
  values(p_meeting,p_user,p_kind,part,'batch-'||b::text||'-'||i,b,i);
  i:=i+1;
 end loop;
 return b;
end $$;
revoke all on function public.club_enqueue_meeting_batch(uuid,uuid,text,text,jsonb,jsonb) from public,anon,authenticated;
grant execute on function public.club_enqueue_meeting_batch(uuid,uuid,text,text,jsonb,jsonb) to service_role;
-- Long transcript summaries are staged; only the final synthesis can publish.
create function club_ops.queue_studio_minutes(p_meeting uuid,p_user uuid,p_text text,p_publish boolean,p_key text) returns void language plpgsql security definer set search_path='' as $$
declare parts jsonb; 
begin
 if length(p_text) not between 3 and 200000 then return;end if;
 if length(p_text)<=60000 then
  insert into public.club_meeting_jobs(meeting_id,requested_by,action,payload,request_key) values(p_meeting,p_user,'minutes',jsonb_build_object('transcript',p_text,'auto_publish',p_publish),p_key)
  on conflict(meeting_id,requested_by,request_key) do nothing;
 else
  select jsonb_agg(jsonb_build_object('transcript',substring(p_text from pos for 30000),'partial',true) order by pos) into parts from generate_series(1,length(p_text),30000) pos;
  perform public.club_enqueue_meeting_batch(p_meeting,p_user,'minutes',p_key,parts,jsonb_build_object('auto_publish',p_publish));
 end if;
end $$;
revoke all on function club_ops.queue_studio_minutes(uuid,uuid,text,boolean,text) from public,anon,authenticated,service_role;
create function club_ops.finish_studio_batch() returns trigger language plpgsql security definer set search_path='' as $$
declare b public.club_meeting_batches; n integer; failed integer; combined text; sources jsonb; allowed boolean; summary text;
begin
 if new.batch_id is null or new.status not in ('complete','failed') or old.status=new.status then return new;end if;
 select * into b from public.club_meeting_batches where id=new.batch_id for update;
 if not found or b.status<>'queued' then return new;end if;
 select count(*) filter(where status in ('complete','failed')),count(*) filter(where status='failed') into n,failed from public.club_meeting_jobs where batch_id=b.id;
 update public.club_meeting_batches set done=n where id=b.id;
 if n<b.total then return new;end if;
 if failed>0 then update public.club_meeting_batches set status='failed',options='{}',result=jsonb_build_object('failed_parts',failed) where id=b.id;return new;end if;
 if b.kind='translate' then
  select string_agg(result->>'translation',E'\n\n' order by part_index) into combined from public.club_meeting_jobs where batch_id=b.id;
  update public.club_meeting_batches set status='complete',options='{}',result=jsonb_build_object('translation',combined,'language',b.options->>'language') where id=b.id;
 elsif b.kind='transcribe' then
  select string_agg(result->>'transcript',E'\n\n' order by part_index),jsonb_agg(jsonb_build_object('path',result->>'audio_path','offset',coalesce((result->>'audio_offset')::integer,0),'duration',coalesce((result->>'audio_duration')::integer,0)) order by part_index) into combined,sources from public.club_meeting_jobs where batch_id=b.id;
  if length(combined)>200000 then update public.club_meeting_batches set status='failed',options='{}',result=jsonb_build_object('reason','Transcript exceeds 200,000 characters; individual parts remain available.') where id=b.id;return new;end if;
  update public.club_meeting_batches set status='complete',options='{}',result=jsonb_build_object('transcript',combined,'audio_parts',sources::text) where id=b.id;
  select exists(select 1 from public.profiles p join auth.users u on u.id=p.id where p.id=b.requested_by and u.deleted_at is null and (u.banned_until is null or u.banned_until<=now()) and (p.role='admin' or public.club_meeting_worker_allowed(p.id))) into allowed;
  if allowed and b.options->>'auto_minutes'='true' and exists(select 1 from club_ops.cases where id=b.meeting_id and kind='Meeting' and stage='Open') then
   perform club_ops.queue_studio_minutes(b.meeting_id,b.requested_by,combined,b.options->>'auto_publish'='true','studio-batch-minutes-'||b.id::text);
  end if;
 else
  select string_agg('Section '||(part_index+1)::text||E'\n'||(result->>'minutes')||E'\nProposed actions:\n'||(result->>'actions'),E'\n\n' order by part_index) into summary from public.club_meeting_jobs where batch_id=b.id;
  if length(summary)>60000 then update public.club_meeting_batches set status='failed',options='{}',result=jsonb_build_object('reason','Combined section summaries exceed the synthesis limit.') where id=b.id;return new;end if;
  insert into public.club_meeting_jobs(meeting_id,requested_by,action,payload,request_key) values(b.meeting_id,b.requested_by,'minutes',jsonb_build_object('transcript',summary,'synthesis',true,'auto_publish',b.options->>'auto_publish'='true'),'studio-synthesis-'||b.id::text) on conflict(meeting_id,requested_by,request_key) do nothing;
  update public.club_meeting_batches set status='complete',options='{}',result=jsonb_build_object('publication','minutes_queued') where id=b.id;
 end if;
 return new;
end $$;
revoke all on function club_ops.finish_studio_batch() from public,anon,authenticated,service_role;
create trigger meeting_batch_completion after update of status on public.club_meeting_jobs for each row execute function club_ops.finish_studio_batch();
create table public.club_meeting_versions(
 id uuid primary key default gen_random_uuid(),meeting_id uuid not null references club_ops.cases(id) on delete cascade,
 transcript text not null,minutes text not null,actions text not null,
 saved_at timestamptz not null,saved_by uuid references public.profiles(id) on delete set null
);
alter table public.club_meeting_versions enable row level security;
revoke all on public.club_meeting_versions from public,anon,authenticated;
grant select on public.club_meeting_versions to authenticated;
create policy meeting_versions_read on public.club_meeting_versions for select to authenticated using(public.club_meeting_document_allowed(meeting_id));
create index meeting_versions_recent on public.club_meeting_versions(meeting_id,saved_at desc,id);
create function club_ops.archive_meeting_version() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if row(old.transcript,old.minutes,old.actions) is distinct from row(new.transcript,new.minutes,new.actions) then
  insert into public.club_meeting_versions(meeting_id,transcript,minutes,actions,saved_at,saved_by) values(old.meeting_id,old.transcript,old.minutes,old.actions,old.updated_at,old.updated_by);
  delete from public.club_meeting_versions where id in (select id from public.club_meeting_versions where meeting_id=old.meeting_id order by saved_at desc,id offset 100);
 end if;return new;
end $$;
revoke all on function club_ops.archive_meeting_version() from public,anon,authenticated,service_role;
create trigger meeting_version_history before update on public.club_meeting_drafts for each row execute function club_ops.archive_meeting_version();
create table public.club_meeting_actions(
 id uuid primary key default gen_random_uuid(),meeting_id uuid not null references club_ops.cases(id) on delete cascade,
 assignee uuid not null references public.profiles(id) on delete cascade,task text not null check(length(trim(task)) between 3 and 1000),
 due_date date,status text not null default 'Pending' check(status in ('Pending','Completed','Cancelled')),
 assigned_by uuid references public.profiles(id) on delete set null,created_at timestamptz not null default now(),completed_at timestamptz,
 unique(meeting_id,assignee,task)
);
alter table public.club_meeting_actions enable row level security;
revoke all on public.club_meeting_actions from public,anon,authenticated;
grant select on public.club_meeting_actions to authenticated;
create policy meeting_actions_read on public.club_meeting_actions for select to authenticated using(public.club_meeting_document_allowed(meeting_id) or (assignee=auth.uid() and public.finance_allowed()));
alter table public.notifications drop constraint notifications_type_check;
alter table public.notifications add constraint notifications_type_check check(type in ('event','event_update','event_reminder','event_cancelled','event_rsvp','announcement','meeting_action'));
create function public.club_assign_meeting_action(p_meeting uuid,p_assignee uuid,p_task text,p_due date default null) returns uuid language plpgsql security definer set search_path='' as $$
declare a uuid;
begin
 if not public.club_meeting_document_allowed(p_meeting) then raise exception 'Verified officer required';end if;
 if not exists(select 1 from club_ops.cases where id=p_meeting and kind='Meeting' and stage='Closed' and length(trim(response))>0) then raise exception 'Publish meeting minutes first';end if;
 if not exists(select 1 from public.profiles p join auth.users u on p.id=u.id where p.id=p_assignee and p.membership_status in ('Active','Dues Paid') and u.deleted_at is null and (u.banned_until is null or u.banned_until<=now()) and not exists(select 1 from club_ops.test_accounts t where t.member=p.id)) then raise exception 'Choose an active member';end if;
 if length(trim(coalesce(p_task,''))) not between 3 and 1000 or (p_due is not null and not isfinite(p_due)) then raise exception 'Check action details';end if;
 insert into public.club_meeting_actions(meeting_id,assignee,task,due_date,assigned_by) values(p_meeting,p_assignee,trim(p_task),p_due,auth.uid()) on conflict(meeting_id,assignee,task) do nothing returning id into a;
 if a is null then select id into a from public.club_meeting_actions where meeting_id=p_meeting and assignee=p_assignee and task=trim(p_task);return a;end if;
 insert into public.notifications(user_id,type,related_id,title,body,href) values(p_assignee,'meeting_action',a,'Meeting action assigned','You have a new meeting action. Open your dashboard to review it.','/dashboard#meeting-actions') on conflict(user_id,type,related_id) do nothing;
 insert into club_ops.history(actor,action,subject) values(auth.uid(),'Assign Meeting action',a::text);
 return a;
end $$;
revoke all on function public.club_assign_meeting_action(uuid,uuid,text,date) from public,anon,authenticated;
grant execute on function public.club_assign_meeting_action(uuid,uuid,text,date) to authenticated;
create function public.club_update_meeting_action(p_id uuid,p_status text) returns void language plpgsql security definer set search_path='' as $$
declare row public.club_meeting_actions;
begin
 select * into row from public.club_meeting_actions where id=p_id for update;
 if not found or p_status not in ('Completed','Cancelled','Pending') then raise exception 'Invalid action';end if;
 if not public.club_meeting_document_allowed(row.meeting_id) and not (row.assignee=auth.uid() and public.finance_allowed() and row.status='Pending' and p_status='Completed') then raise exception 'Action unavailable';end if;
 update public.club_meeting_actions set status=p_status,completed_at=case when p_status='Completed' then now() else null end where id=p_id;
 insert into club_ops.history(actor,action,subject) values(auth.uid(),'Meeting action '||p_status,p_id::text);
end $$;
revoke all on function public.club_update_meeting_action(uuid,text) from public,anon,authenticated;
grant execute on function public.club_update_meeting_action(uuid,text) to authenticated;
