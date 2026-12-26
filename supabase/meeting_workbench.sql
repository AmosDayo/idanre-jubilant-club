-- Preserve shared agendas and official minutes; restrict participation and joining links independently.
alter table club_ops.meeting_schedule drop constraint meeting_schedule_link_access_check;
alter table club_ops.meeting_schedule add constraint meeting_schedule_link_access_check check(link_access in ('Members','Officers','Selected'));
create table club_ops.meeting_invitees(
 meeting_id uuid references club_ops.meeting_schedule(meeting_id) on delete cascade,
 member uuid references public.profiles(id) on delete cascade,primary key(meeting_id,member)
);
create table club_ops.meeting_attendance(
 meeting_id uuid references club_ops.meeting_schedule(meeting_id) on delete cascade,
 member uuid references public.profiles(id) on delete cascade,
 present boolean not null default true,method text not null check(method in ('Officer','QR','Virtual')),
 checked_in_by uuid references public.profiles(id) on delete set null,
 checked_in_at timestamptz not null default now(),primary key(meeting_id,member)
);
create table club_ops.meeting_agenda_items(
 id uuid primary key default gen_random_uuid(),meeting_id uuid not null references club_ops.meeting_schedule(meeting_id) on delete cascade,
 ordinal integer not null,topic text not null check(length(topic) between 3 and 180),
 presenter text not null default '' check(length(presenter)<=100),planned_minutes integer not null check(planned_minutes between 1 and 540),
 status text not null default 'Pending' check(status in ('Pending','In progress','Completed','Deferred')),
 started_at timestamptz,ended_at timestamptz,unique(meeting_id,ordinal)
);
create unique index one_active_meeting_agenda on club_ops.meeting_agenda_items(meeting_id) where status='In progress';
alter table club_ops.meeting_invitees enable row level security;
alter table club_ops.meeting_attendance enable row level security;
alter table club_ops.meeting_agenda_items enable row level security;
revoke all on club_ops.meeting_invitees,club_ops.meeting_attendance,club_ops.meeting_agenda_items from public,anon,authenticated;

create or replace function club_ops.meeting_member_eligible(p_meeting uuid,p_member uuid) returns boolean
language sql stable set search_path='' as $$
 select exists(select 1 from club_ops.meeting_schedule s join club_ops.cases c on c.id=s.meeting_id
 join public.profiles p on p.id=p_member join auth.users u on u.id=p.id
 where s.meeting_id=p_meeting and p.membership_status in ('Active','Dues Paid')
 and u.deleted_at is null and (u.banned_until is null or u.banned_until<=now())
 and exists(select 1 from club_ops.test_accounts t where t.member=p.id)=exists(select 1 from club_ops.test_accounts t where t.member=c.author)
 and (s.link_access='Members'
 or (s.link_access='Selected' and exists(select 1 from club_ops.meeting_invitees i where i.meeting_id=s.meeting_id and i.member=p.id))
 or p.role='admin' or exists(select 1 from club_ops.officers o join club_ops.role_catalog r on r.name=o.office where o.person=p.id and r.permission_key in ('secretary','president'))));
$$;
revoke all on function club_ops.meeting_member_eligible(uuid,uuid) from public,anon,authenticated;
create or replace function club_ops.meeting_link_allowed(p_meeting uuid) returns boolean
language sql stable set search_path='' as $$
 select club_ops.meeting_member_eligible(p_meeting,auth.uid()) and exists(
 select 1 from club_ops.meeting_schedule s where s.meeting_id=p_meeting and (
 s.link_access='Members' or (s.link_access='Selected' and exists(select 1 from club_ops.meeting_invitees i where i.meeting_id=s.meeting_id and i.member=auth.uid()))
 or public.club_meeting_document_allowed(s.meeting_id)));
$$;
revoke all on function club_ops.meeting_link_allowed(uuid) from public,anon,authenticated;

create or replace function public.club_meeting_schedule_create(p jsonb) returns uuid
language plpgsql security definer set search_path='' as $$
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
 insert into club_ops.meeting_schedule(meeting_id,title,category,start_at,duration_minutes,format,venue,provider,join_url,link_access,chair,rsvp_enabled,reminders)
 values(mid,ttl,p->>'category',(d+tm) at time zone 'Africa/Lagos',mins,typ,case when typ='Virtual' then '' else loc end,prov,url,access,trim(coalesce(p->>'chair','')),coalesce((p->>'rsvp')::boolean,false),coalesce((p->>'reminders')::boolean,false));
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
end $$;

create or replace function public.club_meeting_schedule_list() returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare actor uuid:=auth.uid(); elevated boolean:=coalesce(auth.jwt()->>'aal'='aal2',false);
begin
 if actor is null or public.finance_allowed() is not true or (public.is_admin() and not elevated) then raise exception 'Active membership required';end if;
 return coalesce((select jsonb_agg(jsonb_build_object('meeting_id',s.meeting_id,'title',s.title,'category',s.category,'start_at',s.start_at,'duration_minutes',s.duration_minutes,'format',s.format,'venue',s.venue,'provider',s.provider,'link_access',s.link_access,'chair',s.chair,'rsvp_enabled',s.rsvp_enabled,'started_at',s.started_at,'ended_at',s.ended_at,'stage',c.stage,
 'join_url',case when c.stage='Open' and s.ended_at is null and club_ops.meeting_link_allowed(s.meeting_id) then s.join_url end,
 'can_participate',club_ops.meeting_link_allowed(s.meeting_id),'my_rsvp',(select r.response from club_ops.meeting_rsvps r where r.meeting_id=s.meeting_id and r.member=actor),
 'attending',case when public.club_meeting_document_allowed(s.meeting_id) then (select count(*) from club_ops.meeting_rsvps r where r.meeting_id=s.meeting_id and r.response='Attending') end,
 'responses',case when public.club_meeting_document_allowed(s.meeting_id) then (select jsonb_object_agg(q.response,q.n) from (select r.response,count(*) n from club_ops.meeting_rsvps r where r.meeting_id=s.meeting_id group by r.response) q) end
 ) order by s.start_at) from club_ops.meeting_schedule s join club_ops.cases c on c.id=s.meeting_id where c.kind='Meeting'),'[]'::jsonb);
end $$;

create or replace function public.club_meeting_rsvp(p_meeting uuid,p_response text) returns void
language plpgsql security definer set search_path='' as $$
declare actor uuid:=auth.uid();
begin
 if actor is null or public.finance_allowed() is not true or (public.is_admin() and (auth.jwt()->>'aal') is distinct from 'aal2') then raise exception 'Active membership required';end if;
 if p_response not in ('Attending','Tentative','Not attending','Apology') then raise exception 'Invalid response';end if;
 if not exists(select 1 from club_ops.meeting_schedule s join club_ops.cases c on c.id=s.meeting_id where s.meeting_id=p_meeting and s.rsvp_enabled and c.stage='Open' and s.started_at is null and s.ended_at is null and now()<s.start_at and club_ops.meeting_link_allowed(s.meeting_id)) then raise exception 'RSVP is unavailable';end if;
 insert into club_ops.meeting_rsvps(meeting_id,member,response) values(p_meeting,actor,p_response)
 on conflict(meeting_id,member) do update set response=excluded.response,updated_at=now();
end $$;

create or replace function public.club_meeting_reminders() returns integer
language plpgsql security definer set search_path='' as $$
declare n integer;
begin
 insert into public.notifications(user_id,type,related_id,title,body,href)
 select p.id,'announcement',md5('meeting-reminder-'||s.meeting_id::text)::uuid,'Upcoming club meeting','A meeting is scheduled within the next 24 hours. Open the secure meeting centre to review details.','/dashboard/office/meetings/'||s.meeting_id::text
 from club_ops.meeting_schedule s join club_ops.cases c on c.id=s.meeting_id cross join public.profiles p join auth.users u on u.id=p.id
 where s.reminders and s.start_at>now() and s.start_at<=now()+interval '24 hours' and c.stage='Open' and s.started_at is null and s.ended_at is null
 and p.membership_status in ('Active','Dues Paid') and u.deleted_at is null and (u.banned_until is null or u.banned_until<=now())
 and club_ops.meeting_member_eligible(s.meeting_id,p.id)
 on conflict do nothing;
 get diagnostics n=row_count;return n;
end $$;


create or replace function public.club_meeting_workbench(p_meeting uuid) returns jsonb
language plpgsql stable security definer set search_path='' as $$
begin
 if public.club_meeting_document_allowed(p_meeting) is not true or not exists(select 1 from club_ops.meeting_schedule s where s.meeting_id=p_meeting) then raise exception 'Verified meeting officer required';end if;
 return jsonb_build_object(
 'eligible',coalesce((select jsonb_agg(jsonb_build_object('id',p.id,'name',p.full_name) order by p.full_name,p.id) from public.profiles p where club_ops.meeting_member_eligible(p_meeting,p.id)),'[]'::jsonb),
 'attendance',coalesce((select jsonb_agg(jsonb_build_object('member',a.member,'name',p.full_name,'present',a.present,'method',a.method,'checked_in_at',a.checked_in_at) order by p.full_name,p.id) from club_ops.meeting_attendance a join public.profiles p on p.id=a.member where a.meeting_id=p_meeting),'[]'::jsonb),
 'agenda',coalesce((select jsonb_agg(to_jsonb(a) order by a.ordinal) from club_ops.meeting_agenda_items a where a.meeting_id=p_meeting),'[]'::jsonb)
 );
end $$;
revoke all on function public.club_meeting_workbench(uuid) from public,anon,authenticated;
grant execute on function public.club_meeting_workbench(uuid) to authenticated;

create or replace function public.club_meeting_checkin(p_meeting uuid,p_member uuid,p_method text,p_present boolean) returns void
language plpgsql security definer set search_path='' as $$
begin
 if public.club_meeting_document_allowed(p_meeting) is not true or p_present is null or p_method not in ('Officer','QR','Virtual') then raise exception 'Verified meeting officer required';end if;
 perform 1 from club_ops.cases where id=p_meeting and kind='Meeting' and stage='Open' for update;
 if not found then raise exception 'Meeting is closed';end if;
 perform 1 from club_ops.meeting_schedule s where s.meeting_id=p_meeting and s.ended_at is null and (p_method<>'QR' or s.format in ('Physical','Hybrid')) and (p_method<>'Virtual' or s.format in ('Virtual','Hybrid')) for update;
 if not found then raise exception 'Check-in unavailable for this meeting';end if;
 if not club_ops.meeting_member_eligible(p_meeting,p_member) then raise exception 'Member is not eligible for this meeting';end if;
 if p_present then
 insert into club_ops.meeting_attendance(meeting_id,member,method,checked_in_by) values(p_meeting,p_member,p_method,auth.uid())
 on conflict(meeting_id,member) do update set present=true,method=excluded.method,checked_in_by=excluded.checked_in_by,checked_in_at=now() where not club_ops.meeting_attendance.present;
 else
 update club_ops.meeting_attendance set present=false,checked_in_by=auth.uid() where meeting_id=p_meeting and member=p_member and present;
 end if;
 if found then insert into club_ops.history(actor,action,subject) values(auth.uid(),case when p_present then 'Meeting attendance confirmed' else 'Meeting attendance corrected' end,p_meeting::text||':'||p_member::text);end if;
end $$;
revoke all on function public.club_meeting_checkin(uuid,uuid,text,boolean) from public,anon,authenticated;
grant execute on function public.club_meeting_checkin(uuid,uuid,text,boolean) to authenticated;

create or replace function public.club_meeting_agenda_add(p_meeting uuid,p_topic text,p_presenter text,p_minutes integer) returns uuid
language plpgsql security definer set search_path='' as $$
declare aid uuid; n integer;
begin
 if public.club_meeting_document_allowed(p_meeting) is not true then raise exception 'Verified meeting officer required';end if;
 perform 1 from club_ops.cases where id=p_meeting and kind='Meeting' and stage='Open' for update;
 if not found then raise exception 'Meeting is closed';end if;
 perform 1 from club_ops.meeting_schedule where meeting_id=p_meeting and ended_at is null for update;
 if not found then raise exception 'Meeting is ended or unavailable';end if;
 select coalesce(max(ordinal),0)+1 into n from club_ops.meeting_agenda_items where meeting_id=p_meeting;
 if n>100 then raise exception 'Agenda item limit reached';end if;
 insert into club_ops.meeting_agenda_items(meeting_id,ordinal,topic,presenter,planned_minutes) values(p_meeting,n,trim(p_topic),trim(coalesce(p_presenter,'')),p_minutes) returning id into aid;
 insert into club_ops.history(actor,action,subject) values(auth.uid(),'Meeting agenda item added',p_meeting::text||':'||aid::text);
 return aid;
end $$;
revoke all on function public.club_meeting_agenda_add(uuid,text,text,integer) from public,anon,authenticated;
grant execute on function public.club_meeting_agenda_add(uuid,text,text,integer) to authenticated;

create or replace function public.club_meeting_agenda_update(p_meeting uuid,p_item uuid,p_action text) returns void
language plpgsql security definer set search_path='' as $$
begin
 if public.club_meeting_document_allowed(p_meeting) is not true then raise exception 'Verified meeting officer required';end if;
 perform 1 from club_ops.cases where id=p_meeting and kind='Meeting' and stage='Open' for update;
 if not found then raise exception 'Meeting is closed';end if;
 perform 1 from club_ops.meeting_schedule where meeting_id=p_meeting and ended_at is null for update;
 if not found then raise exception 'Meeting ended';end if;
 if p_action='start' then
 if exists(select 1 from club_ops.meeting_agenda_items where meeting_id=p_meeting and status='In progress') then raise exception 'Finish or defer the current agenda item first';end if;
 update club_ops.meeting_agenda_items set status='In progress',started_at=now(),ended_at=null where id=p_item and meeting_id=p_meeting and status in ('Pending','Deferred');
 elsif p_action='complete' then
 update club_ops.meeting_agenda_items set status='Completed',ended_at=now() where id=p_item and meeting_id=p_meeting and status='In progress';
 elsif p_action='defer' then
 update club_ops.meeting_agenda_items set status='Deferred',ended_at=now() where id=p_item and meeting_id=p_meeting and status in ('Pending','In progress');
 else raise exception 'Invalid agenda action';end if;
 if not found then raise exception 'Agenda state changed';end if;
 insert into club_ops.history(actor,action,subject) values(auth.uid(),'Meeting agenda '||p_action,p_meeting::text||':'||p_item::text);
end $$;
revoke all on function public.club_meeting_agenda_update(uuid,uuid,text) from public,anon,authenticated;
grant execute on function public.club_meeting_agenda_update(uuid,uuid,text) to authenticated;
