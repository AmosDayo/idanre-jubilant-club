alter table public.club_meeting_jobs drop constraint club_meeting_jobs_action_check;
alter table public.club_meeting_jobs add constraint club_meeting_jobs_action_check check(action in ('transcribe','minutes','translate'));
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
  if coalesce(length(trim(transcript_text)),0) not between 3 and 60000 then new.result:=new.result||jsonb_build_object('publication','manual_review_required');return new;end if;
  if not exists(select 1 from club_ops.cases where id=old.meeting_id and kind='Meeting' and stage='Open') then new.result:=new.result||jsonb_build_object('publication','meeting_closed');return new;end if;
  insert into public.club_meeting_jobs(meeting_id,requested_by,action,payload,request_key)
  values(old.meeting_id,old.requested_by,'minutes',jsonb_build_object('transcript',transcript_text,'auto_publish',old.payload->>'auto_publish'='true'),'studio-minutes-'||old.id::text)
  on conflict(meeting_id,requested_by,request_key) do nothing;
  new.result:=new.result||jsonb_build_object('publication','minutes_queued');
 elsif old.action='minutes' and old.payload->>'auto_publish'='true' then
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
revoke all on function club_ops.finish_meeting_studio() from public,anon,authenticated,service_role;
create trigger meeting_studio_completion before update of status on public.club_meeting_jobs for each row execute function club_ops.finish_meeting_studio();
