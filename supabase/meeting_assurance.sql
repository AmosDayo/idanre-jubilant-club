-- Confidentiality is explicit and prospective. Existing shared records are unchanged.
alter table club_ops.meeting_schedule add column confidential boolean not null default false;
alter table club_ops.meeting_schedule add column approval_required boolean not null default true;
alter table club_ops.meeting_schedule add column archived_at timestamptz;
alter table club_ops.meeting_schedule add constraint confidential_meeting_restricted check(not confidential or link_access in ('Officers','Selected'));
create table club_ops.meeting_minute_reviews(
 id uuid primary key default gen_random_uuid(),meeting_id uuid not null references club_ops.meeting_schedule(meeting_id) on delete cascade,
 version integer not null,body text not null check(length(body) between 3 and 24000),
 proposer uuid not null references public.profiles(id),reviewer uuid references public.profiles(id),
 status text not null default 'Pending' check(status in ('Pending','Returned','Published')),
 feedback text check(length(feedback)<=1000),submitted_at timestamptz not null default now(),reviewed_at timestamptz,
 unique(meeting_id,version),check(reviewer is null or reviewer<>proposer)
);
create unique index meeting_one_pending_review on club_ops.meeting_minute_reviews(meeting_id) where status='Pending';
alter table club_ops.meeting_minute_reviews enable row level security;
revoke all on club_ops.meeting_minute_reviews from public,anon,authenticated;
create or replace function public.club_meeting_content_allowed(p_meeting uuid) returns boolean
language sql stable security definer set search_path='' as $$
 select auth.uid() is not null and public.finance_allowed() and (not public.is_admin() or coalesce(auth.jwt()->>'aal'='aal2',false))
 and exists(select 1 from club_ops.cases c left join club_ops.meeting_schedule s on s.meeting_id=c.id where c.id=p_meeting and c.kind='Meeting'
 and (not coalesce(s.confidential,false) or public.club_meeting_document_allowed(c.id) or club_ops.meeting_link_allowed(c.id)));
$$;
revoke all on function public.club_meeting_content_allowed(uuid) from public,anon,authenticated;
grant execute on function public.club_meeting_content_allowed(uuid) to authenticated;
CREATE OR REPLACE FUNCTION public.club_meeting_schedule_create(p jsonb)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare actor uuid:=auth.uid(); mid uuid; nm text; ttl text:=trim(coalesce(p->>'title','')); agenda text:=trim(coalesce(p->>'agenda','')); typ text:=p->>'format'; prov text:=coalesce(p->>'provider',''); url text:=nullif(trim(coalesce(p->>'join_url','')),''); loc text:=trim(coalesce(p->>'venue','')); d date:=(p->>'day')::date; tm time:=(p->>'time')::time; mins integer:=(p->>'duration')::integer; access text:=p->>'link_access'; test_actor boolean;
begin
 if actor is null or public.finance_allowed() is not true or (auth.jwt()->>'aal') is distinct from 'aal2'
 or not (public.is_admin() or club_ops.permission_key() in ('secretary','president')) then raise exception 'Verified meeting officer required';end if;
 if length(ttl) not between 3 and 120 or length(agenda)>1000 or length(ttl||E'\n'||agenda)>1200 or not isfinite(d) or d not between date '1900-01-01' and date '9999-12-31' or tm is null or tm>=time '24:00' or mins not between 15 and 540 or typ not in ('Physical','Virtual','Hybrid') or access not in ('Members','Officers','Selected') then raise exception 'Check meeting title, date, time and format';end if;
 if typ<>'Virtual' and length(loc) not between 1 and 180 then raise exception 'Enter the physical venue';end if;
 if typ='Physical' then url:=null;prov:=''; elsif not club_ops.valid_meeting_url(url,prov) then raise exception 'Enter a valid HTTPS meeting link for the selected provider';end if;
 perform from public.finance_control for update;
 select full_name into nm from public.profiles where id=actor;
 insert into club_ops.cases(kind,author,label,detail,day) values('Meeting',actor,nm,ttl||case when agenda<>'' then E'\n'||agenda else '' end,d) returning id into mid;
 if coalesce((p->>'confidential')::boolean,false) and access='Members' then raise exception 'Confidential meetings require a restricted audience';end if;
 insert into club_ops.meeting_schedule(meeting_id,title,category,start_at,duration_minutes,format,venue,provider,join_url,link_access,chair,rsvp_enabled,reminders,confidential)
 values(mid,ttl,p->>'category',(d+tm) at time zone 'Africa/Lagos',mins,typ,case when typ='Virtual' then '' else loc end,prov,url,access,trim(coalesce(p->>'chair','')),coalesce((p->>'rsvp')::boolean,false),coalesce((p->>'reminders')::boolean,false),coalesce((p->>'confidential')::boolean,false));
 if access='Selected' then
  if jsonb_typeof(p->'invitees') is distinct from 'array' or jsonb_array_length(p->'invitees') not between 1 and 1000 then raise exception 'Select meeting participants';end if;
  insert into club_ops.meeting_invitees(meeting_id,member) select mid,value::uuid from jsonb_array_elements_text(p->'invitees') on conflict do nothing;
  if exists(select 1 from club_ops.meeting_invitees i where i.meeting_id=mid and not club_ops.meeting_member_eligible(mid,i.member)) then raise exception 'Select eligible active participants';end if;
 end if;
 insert into club_ops.history(actor,action,subject) values(actor,'Create Meeting',mid::text);
 update public.finance_control set revision=revision+1 where singleton is true;
 if coalesce((p->>'notify')::boolean,false) then
 select exists(select 1 from club_ops.test_accounts t where t.member=actor) into test_actor;
 insert into public.notifications(user_id,type,related_id,title,body,href)
 select pr.id,'announcement',mid,'New club meeting','A meeting has been scheduled. Open the secure meeting centre for details.','/dashboard/office/meetings/'||mid::text
 from public.profiles pr join auth.users u on u.id=pr.id
 where pr.membership_status in ('Active','Dues Paid') and u.deleted_at is null and (u.banned_until is null or u.banned_until<=now())
 and exists(select 1 from club_ops.test_accounts t where t.member=pr.id)=test_actor
 and club_ops.meeting_member_eligible(mid,pr.id)
 on conflict do nothing;
 end if;
 return mid;
end $function$;
CREATE OR REPLACE FUNCTION public.club_meeting_schedule_list()
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare actor uuid:=auth.uid(); elevated boolean:=coalesce(auth.jwt()->>'aal'='aal2',false);
begin
 if actor is null or public.finance_allowed() is not true or (public.is_admin() and not elevated) then raise exception 'Active membership required';end if;
 return coalesce((select jsonb_agg(jsonb_build_object('meeting_id',s.meeting_id,'title',s.title,'category',s.category,'start_at',s.start_at,'duration_minutes',s.duration_minutes,'format',s.format,'venue',s.venue,'provider',s.provider,'link_access',s.link_access,'chair',s.chair,'rsvp_enabled',s.rsvp_enabled,'started_at',s.started_at,'ended_at',s.ended_at,'stage',c.stage,
 'join_url',case when c.stage='Open' and s.ended_at is null and club_ops.meeting_link_allowed(s.meeting_id) then s.join_url end,
 'confidential',s.confidential,'approval_required',s.approval_required,'archived_at',s.archived_at,'review_pending',exists(select 1 from club_ops.meeting_minute_reviews r where r.meeting_id=s.meeting_id and r.status='Pending'),'can_participate',club_ops.meeting_link_allowed(s.meeting_id),'my_rsvp',(select r.response from club_ops.meeting_rsvps r where r.meeting_id=s.meeting_id and r.member=actor),
 'attending',case when public.club_meeting_document_allowed(s.meeting_id) then (select count(*) from club_ops.meeting_rsvps r where r.meeting_id=s.meeting_id and r.response='Attending') end,
 'responses',case when public.club_meeting_document_allowed(s.meeting_id) then (select jsonb_object_agg(q.response,q.n) from (select r.response,count(*) n from club_ops.meeting_rsvps r where r.meeting_id=s.meeting_id group by r.response) q) end
 ) order by s.start_at) from club_ops.meeting_schedule s join club_ops.cases c on c.id=s.meeting_id where c.kind='Meeting' and public.club_meeting_content_allowed(c.id)),'[]'::jsonb);
end $function$;
CREATE OR REPLACE FUNCTION public.club_overview()
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  role_name text := club_ops.office();
  permission text := club_ops.permission_key();
  elevated boolean := coalesce(auth.jwt()->>'aal' = 'aal2', false);
begin
  if not public.finance_allowed() then raise exception 'Active membership required'; end if;
  return jsonb_build_object(
    'role', role_name,
    'verified', elevated,
    'me', auth.uid(),
    'monthly', (select amount from club_ops.billing where owner_id = (select secretary from public.finance_control)),
    'officers', coalesce((select jsonb_object_agg(office, person) from club_ops.officers), '{}'::jsonb),
    'cases', coalesce((
      select jsonb_agg(to_jsonb(c) || jsonb_build_object(
        'confidential',coalesce((select s.confidential from club_ops.meeting_schedule s where s.meeting_id=c.id),false),
        'voted', exists(select from club_ops.ballots where issue = c.id and voter = auth.uid()),
        'yes', case when stage = 'Closed' then (select count(*) from club_ops.ballots where issue = c.id and choice) end,
        'no', case when stage = 'Closed' then (select count(*) from club_ops.ballots where issue = c.id and not choice) end
      ) order by created desc)
      from club_ops.cases c
      where (kind<>'Meeting' or public.club_meeting_content_allowed(c.id)) and (kind in ('Meeting','Project','Poll','Budget') or author = auth.uid()
        or (elevated and (
          (kind = 'Welfare' and (permission = 'welfare' or (public.is_admin() and (auth.jwt()->>'aal')='aal2')))
          or (kind = 'Dispute' and (permission = 'finance' or (public.is_admin() and (auth.jwt()->>'aal')='aal2')))
          or (kind = 'Expense' and (permission in ('president','treasurer','auditor','finance') or (public.is_admin() and (auth.jwt()->>'aal')='aal2')))
        )))
    ), '[]'::jsonb),
    'history', case when elevated and (public.is_admin() or permission = 'auditor') then coalesce((
      select jsonb_agg(h) from (select * from club_ops.history order by id desc limit 100) h
    ), '[]'::jsonb) else '[]'::jsonb end,
    'archive', case when elevated and (permission = 'finance' or (public.is_admin() and (auth.jwt()->>'aal')='aal2')) then coalesce((
      select jsonb_agg(jsonb_build_object('id',a.id,'name',p.full_name,'title',a.title,'amount',a.amount,'date',coalesce(a.date,a.created_at::date)))
      from public.contributions a join public.profiles p on p.id = a.user_id
      where not exists(select 1 from club_ops.test_accounts t where t.member=a.user_id) and a.status = 'Paid' and not exists(select from club_ops.legacy l where l.id = a.id)
    ), '[]'::jsonb) else '[]'::jsonb end
  );
end $function$;
CREATE OR REPLACE FUNCTION public.portal_topics()
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
 select coalesce(jsonb_agg(jsonb_build_object('label',label,'kind',kind)),'[]') from club_ops.cases where kind in ('Meeting','Project','Poll') and public.finance_allowed() and (kind<>'Meeting' or public.club_meeting_content_allowed(id))
$function$;
CREATE OR REPLACE FUNCTION public.club_assign_meeting_action(p_meeting uuid, p_assignee uuid, p_task text, p_due date DEFAULT NULL::date)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare a uuid;
begin
 if not public.club_meeting_document_allowed(p_meeting) then raise exception 'Verified officer required';end if;
 if not exists(select 1 from club_ops.cases where id=p_meeting and kind='Meeting' and stage='Closed' and length(trim(response))>0) then raise exception 'Publish meeting minutes first';end if;
 if not exists(select 1 from public.profiles p join auth.users u on p.id=u.id where p.id=p_assignee and p.membership_status in ('Active','Dues Paid') and u.deleted_at is null and (u.banned_until is null or u.banned_until<=now()) and not exists(select 1 from club_ops.test_accounts t where t.member=p.id)) then raise exception 'Choose an active member';end if;
 if exists(select 1 from club_ops.meeting_schedule s where s.meeting_id=p_meeting and s.confidential) and not club_ops.meeting_member_eligible(p_meeting,p_assignee) then raise exception 'Choose an authorised confidential meeting participant';end if;
 if length(trim(coalesce(p_task,''))) not between 3 and 1000 or (p_due is not null and not isfinite(p_due)) then raise exception 'Check action details';end if;
 insert into public.club_meeting_actions(meeting_id,assignee,task,due_date,assigned_by) values(p_meeting,p_assignee,trim(p_task),p_due,auth.uid()) on conflict(meeting_id,assignee,task) do nothing returning id into a;
 if a is null then select id into a from public.club_meeting_actions where meeting_id=p_meeting and assignee=p_assignee and task=trim(p_task);return a;end if;
 insert into public.notifications(user_id,type,related_id,title,body,href) values(p_assignee,'meeting_action',a,'Meeting action assigned','You have a new meeting action. Open your dashboard to review it.','/dashboard#meeting-actions') on conflict(user_id,type,related_id) do nothing;
 insert into club_ops.history(actor,action,subject) values(auth.uid(),'Assign Meeting action',a::text);
 return a;
end $function$;
CREATE OR REPLACE FUNCTION public.club_update_meeting_action(p_id uuid, p_status text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare row public.club_meeting_actions;
begin
 select * into row from public.club_meeting_actions where id=p_id for update;
 if not found or p_status not in ('Completed','Cancelled','Pending') then raise exception 'Invalid action';end if;
 if not coalesce(public.club_meeting_document_allowed(row.meeting_id),false) and not coalesce(row.assignee=auth.uid() and public.finance_allowed() and public.club_meeting_content_allowed(row.meeting_id) and row.status='Pending' and p_status='Completed',false) then raise exception 'Action unavailable';end if;
 update public.club_meeting_actions set status=p_status,completed_at=case when p_status='Completed' then now() else null end where id=p_id;
 insert into club_ops.history(actor,action,subject) values(auth.uid(),'Meeting action '||p_status,p_id::text);
end $function$;
CREATE OR REPLACE FUNCTION club_ops.finish_meeting_studio()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
 allowed boolean;
 minutes_text text;
 actions_text text;
 transcript_text text;
 published_text text;
begin
 if old.status <> 'running' or new.status <> 'complete' or new.result is null then return new; end if;
 if old.action not in ('transcribe','minutes') then return new; end if;
 if old.payload->>'auto_minutes' is distinct from 'true' and old.payload->>'auto_publish' is distinct from 'true' then return new; end if;
 select exists(select 1 from public.profiles p join auth.users u on u.id=p.id
  where p.id=old.requested_by and u.deleted_at is null and (u.banned_until is null or u.banned_until<=now())
  and (p.role='admin' or (p.membership_status in ('Active','Dues Paid') and public.club_meeting_worker_allowed(p.id)))) into allowed;
 if not allowed then new.result:=new.result||jsonb_build_object('publication','authorisation_changed');return new;end if;
 if old.action='transcribe' and old.payload->>'auto_minutes'='true' then
  transcript_text:=new.result->>'transcript';
  if coalesce(length(trim(transcript_text)),0) not between 3 and 200000 then new.result:=new.result||jsonb_build_object('publication','manual_review_required');return new;end if;
  if not exists(select 1 from club_ops.cases where id=old.meeting_id and kind='Meeting' and stage='Open') then new.result:=new.result||jsonb_build_object('publication','meeting_closed');return new;end if;
  perform club_ops.queue_studio_minutes(old.meeting_id,old.requested_by,transcript_text,old.payload->>'auto_publish'='true','studio-minutes-'||old.id::text);
  new.result:=new.result||jsonb_build_object('publication','minutes_queued');
 elsif old.action='minutes' and old.payload->>'auto_publish'='true' then
  if exists(select 1 from club_ops.meeting_schedule s where s.meeting_id=old.meeting_id and s.approval_required) then new.result:=new.result||jsonb_build_object('publication','manual_review_required');return new;end if;
  minutes_text:=trim(new.result->>'minutes');actions_text:=trim(coalesce(new.result->>'actions',''));
  if coalesce(length(minutes_text),0) not between 3 and 12000 or length(actions_text)>12000 then new.result:=new.result||jsonb_build_object('publication','manual_review_required');return new;end if;
  perform 1 from public.finance_control where singleton is true for update;
  published_text:='AI-GENERATED MINUTES — automatically published by an authorised officer. Review for accuracy.'||E'\n\n'||minutes_text||case when actions_text<>'' then E'\n\nPROPOSED ACTION ITEMS (not assigned)\n'||actions_text else '' end;
  update club_ops.cases set stage='Closed',response=published_text,final_review=old.requested_by where id=old.meeting_id and kind='Meeting' and stage='Open' and (response is null or trim(response)='');
  if found then
   insert into club_ops.history(actor,action,subject) values(old.requested_by,'AI auto-publish Meeting',old.meeting_id::text);
   update public.finance_control set revision=revision+1 where singleton is true;
   new.result:=new.result||jsonb_build_object('publication','published');
  else new.result:=new.result||jsonb_build_object('publication','meeting_closed');end if;
 end if;
 return new;
end $function$;

alter policy meeting_actions_read on public.club_meeting_actions using (public.club_meeting_document_allowed(meeting_id) or (assignee=auth.uid() and public.finance_allowed() and public.club_meeting_content_allowed(meeting_id)));

-- Every publication path, including older clients and service-worker jobs, is guarded.
create or replace function club_ops.guard_reviewed_minutes() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if new.kind='Meeting' and exists(select 1 from club_ops.meeting_schedule s where s.meeting_id=new.id and s.approval_required) then
  if old.stage='Closed' and (new.stage is distinct from old.stage or new.response is distinct from old.response) then raise exception 'Published minutes are immutable';end if;
  if new.stage='Closed' and old.stage is distinct from 'Closed' and not exists(select 1 from club_ops.meeting_minute_reviews r where r.meeting_id=new.id and r.status='Published' and r.body=new.response and r.reviewer=new.final_review and r.reviewer is distinct from r.proposer) then raise exception 'Independent minutes approval required';end if;
 end if;
 return new;
end $$;
revoke all on function club_ops.guard_reviewed_minutes() from public,anon,authenticated;
create trigger guard_reviewed_minutes before update of stage,response on club_ops.cases for each row execute function club_ops.guard_reviewed_minutes();

create or replace function public.club_meeting_review_list(p_meeting uuid) returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
 if public.club_meeting_document_allowed(p_meeting) is not true then raise exception 'Verified officer required';end if;
 return coalesce((select jsonb_agg(jsonb_build_object('id',r.id,'version',r.version,'body',r.body,'status',r.status,'feedback',r.feedback,'proposer',p.full_name,'reviewer',q.full_name,'mine',r.proposer=auth.uid(),'submitted_at',r.submitted_at,'reviewed_at',r.reviewed_at) order by r.version desc) from club_ops.meeting_minute_reviews r join public.profiles p on p.id=r.proposer left join public.profiles q on q.id=r.reviewer where r.meeting_id=p_meeting),'[]'::jsonb);
end $$;
revoke all on function public.club_meeting_review_list(uuid) from public,anon,authenticated;
grant execute on function public.club_meeting_review_list(uuid) to authenticated;

create or replace function public.club_meeting_review_submit(p_meeting uuid,p_body text) returns uuid language plpgsql security definer set search_path='' as $$
declare v integer; rid uuid;
begin
 if public.club_meeting_document_allowed(p_meeting) is not true then raise exception 'Verified officer required';end if;
 if coalesce(length(trim(p_body)),0) not between 3 and 24000 then raise exception 'Enter reviewed minutes (3–24,000 characters)';end if;
 perform from public.finance_control for update;
 perform 1 from club_ops.cases c join club_ops.meeting_schedule s on s.meeting_id=c.id where c.id=p_meeting and c.stage='Open' and s.approval_required and s.ended_at is not null for update of c,s;
 if not found then raise exception 'End the meeting before submitting minutes';end if;
 if exists(select 1 from club_ops.meeting_minute_reviews where meeting_id=p_meeting and status='Pending') then raise exception 'A version is already awaiting independent review';end if;
 select coalesce(max(version),0)+1 into v from club_ops.meeting_minute_reviews where meeting_id=p_meeting;
 insert into club_ops.meeting_minute_reviews(meeting_id,version,body,proposer) values(p_meeting,v,trim(p_body),auth.uid()) returning id into rid;
 insert into club_ops.history(actor,action,subject) values(auth.uid(),'Submit Meeting minutes',p_meeting::text);
 update public.finance_control set revision=revision+1 where singleton is true;
 return rid;
end $$;
revoke all on function public.club_meeting_review_submit(uuid,text) from public,anon,authenticated;
grant execute on function public.club_meeting_review_submit(uuid,text) to authenticated;

create or replace function public.club_meeting_review_decide(p_meeting uuid,p_review uuid,p_decision text,p_feedback text default '') returns void language plpgsql security definer set search_path='' as $$
declare r club_ops.meeting_minute_reviews; actor uuid:=auth.uid();
begin
 if public.club_meeting_document_allowed(p_meeting) is not true or p_decision not in ('Publish','Return') then raise exception 'Verified officer required';end if;
 if p_decision='Return' and coalesce(length(trim(p_feedback)),0) not between 3 and 1000 then raise exception 'Enter a reason for returning the minutes';end if;
 perform from public.finance_control for update;
 perform 1 from club_ops.cases c join club_ops.meeting_schedule s on s.meeting_id=c.id where c.id=p_meeting and c.stage='Open' and s.approval_required and s.ended_at is not null for update of c,s;
 if not found then raise exception 'Meeting is unavailable for review';end if;
 select * into r from club_ops.meeting_minute_reviews where id=p_review and meeting_id=p_meeting and status='Pending' for update;
 if not found or r.proposer=actor then raise exception 'A different verified officer must review this version';end if;
 update club_ops.meeting_minute_reviews set reviewer=actor,reviewed_at=now(),status=case when p_decision='Publish' then 'Published' else 'Returned' end,feedback=case when p_decision='Return' then trim(p_feedback) else null end where id=r.id;
 if p_decision='Publish' then
  update club_ops.cases set stage='Closed',response=r.body,final_review=actor where id=p_meeting and stage='Open';
  if not found then raise exception 'Meeting status changed';end if;
 end if;
 insert into club_ops.history(actor,action,subject) values(actor,p_decision||' Meeting minutes',p_meeting::text);
 update public.finance_control set revision=revision+1 where singleton is true;
end $$;
revoke all on function public.club_meeting_review_decide(uuid,uuid,text,text) from public,anon,authenticated;
grant execute on function public.club_meeting_review_decide(uuid,uuid,text,text) to authenticated;

create or replace function public.club_meeting_archive(p_meeting uuid,p_archive boolean) returns void language plpgsql security definer set search_path='' as $$
begin
 if public.club_meeting_document_allowed(p_meeting) is not true or p_archive is null then raise exception 'Verified officer required';end if;
 perform from public.finance_control for update;
 perform 1 from club_ops.cases where id=p_meeting and kind='Meeting' and stage='Closed' for update;
 if not found then raise exception 'Publish minutes before archiving';end if;
 update club_ops.meeting_schedule set archived_at=case when p_archive then now() else null end where meeting_id=p_meeting;
 if not found then raise exception 'Scheduling record unavailable';end if;
 insert into club_ops.history(actor,action,subject) values(auth.uid(),case when p_archive then 'Archive Meeting' else 'Restore Meeting archive' end,p_meeting::text);
 update public.finance_control set revision=revision+1 where singleton is true;
end $$;
revoke all on function public.club_meeting_archive(uuid,boolean) from public,anon,authenticated;
grant execute on function public.club_meeting_archive(uuid,boolean) to authenticated;
