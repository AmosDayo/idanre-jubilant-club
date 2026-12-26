-- Additive scheduling metadata. The existing cases table remains the official minutes register.
create table if not exists club_ops.meeting_schedule(
 meeting_id uuid primary key references club_ops.cases(id) on delete cascade,
 title text not null check(length(title) between 3 and 120),
 category text not null check(category in ('General','Executive','Annual General','Emergency','Committee')),
 start_at timestamptz not null,duration_minutes integer not null check(duration_minutes between 15 and 540),
 format text not null check(format in ('Physical','Virtual','Hybrid')),
 venue text not null default '' check(length(venue)<=180),
 provider text not null default '' check(provider in ('','Teams','Zoom','Google Meet','WhatsApp','Other')),
 join_url text check(length(join_url)<=2048),
 link_access text not null check(link_access in ('Members','Officers')),
 chair text not null default '' check(length(chair)<=100),
 rsvp_enabled boolean not null default true,reminders boolean not null default true,
 started_at timestamptz,ended_at timestamptz,
 check((format='Physical' and join_url is null and provider='') or (format in ('Virtual','Hybrid') and join_url is not null and provider<>'')),
 check(format='Virtual' or length(venue)>0)
);
create table if not exists club_ops.meeting_rsvps(
 meeting_id uuid references club_ops.meeting_schedule(meeting_id) on delete cascade,
 member uuid references public.profiles(id) on delete cascade,
 response text not null check(response in ('Attending','Tentative','Not attending','Apology')),
 updated_at timestamptz not null default now(),primary key(meeting_id,member)
);
alter table club_ops.meeting_schedule enable row level security;
alter table club_ops.meeting_rsvps enable row level security;
revoke all on club_ops.meeting_schedule,club_ops.meeting_rsvps from public,anon,authenticated;
-- The server must enforce link validation, not just the browser.
create or replace function club_ops.valid_meeting_url(p_url text,p_provider text) returns boolean
language sql immutable set search_path='' as $$
 select coalesce(length(p_url) between 12 and 2048
 and p_url ~ '^https://[A-Za-z0-9]([A-Za-z0-9.-]*[A-Za-z0-9])?\.[A-Za-z]{2,}([/?#][^[:space:]<>"]*)?$'
 and position(chr(92) in p_url)=0
 and case p_provider
 when 'Teams' then p_url ~ '^https://(teams\.microsoft\.com|teams\.live\.com)([/?#]|$)'
 when 'Zoom' then p_url ~ '^https://([A-Za-z0-9-]+\.)?zoom\.us([/?#]|$)'
 when 'Google Meet' then p_url ~ '^https://meet\.google\.com([/?#]|$)'
 when 'WhatsApp' then p_url ~ '^https://call\.whatsapp\.com([/?#]|$)'
 when 'Other' then true else false end,false);
$$;
revoke all on function club_ops.valid_meeting_url(text,text) from public,anon,authenticated;

create or replace function public.club_meeting_schedule_create(p jsonb) returns uuid
language plpgsql security definer set search_path='' as $$
declare actor uuid:=auth.uid(); mid uuid; nm text; ttl text:=trim(coalesce(p->>'title','')); agenda text:=trim(coalesce(p->>'agenda','')); typ text:=p->>'format'; prov text:=coalesce(p->>'provider',''); url text:=nullif(trim(coalesce(p->>'join_url','')),''); loc text:=trim(coalesce(p->>'venue','')); d date:=(p->>'day')::date; tm time:=(p->>'time')::time; mins integer:=(p->>'duration')::integer; access text:=p->>'link_access'; test_actor boolean;
begin
 if actor is null or public.finance_allowed() is not true or (auth.jwt()->>'aal') is distinct from 'aal2'
 or not (public.is_admin() or club_ops.permission_key() in ('secretary','president')) then raise exception 'Verified meeting officer required';end if;
 if length(ttl) not between 3 and 120 or length(agenda)>1000 or length(ttl||E'\n'||agenda)>1200 or not isfinite(d) or d not between date '1900-01-01' and date '9999-12-31' or tm is null or tm>=time '24:00' or mins not between 15 and 540 or typ not in ('Physical','Virtual','Hybrid') or access not in ('Members','Officers') then raise exception 'Check meeting title, date, time and format';end if;
 if typ<>'Virtual' and length(loc) not between 1 and 180 then raise exception 'Enter the physical venue';end if;
 if typ='Physical' then url:=null;prov:=''; elsif not club_ops.valid_meeting_url(url,prov) then raise exception 'Enter a valid HTTPS meeting link for the selected provider';end if;
 perform from public.finance_control for update;
 select full_name into nm from public.profiles where id=actor;
 insert into club_ops.cases(kind,author,label,detail,day) values('Meeting',actor,nm,ttl||case when agenda<>'' then E'\n'||agenda else '' end,d) returning id into mid;
 insert into club_ops.meeting_schedule(meeting_id,title,category,start_at,duration_minutes,format,venue,provider,join_url,link_access,chair,rsvp_enabled,reminders)
 values(mid,ttl,p->>'category',(d+tm) at time zone 'Africa/Lagos',mins,typ,case when typ='Virtual' then '' else loc end,prov,url,access,trim(coalesce(p->>'chair','')),coalesce((p->>'rsvp')::boolean,false),coalesce((p->>'reminders')::boolean,false));
 insert into club_ops.history(actor,action,subject) values(actor,'Create Meeting',mid::text);
 update public.finance_control set revision=revision+1 where singleton is true;
 if coalesce((p->>'notify')::boolean,false) then
 select exists(select 1 from club_ops.test_accounts t where t.member=actor) into test_actor;
 insert into public.notifications(user_id,type,related_id,title,body,href)
 select pr.id,'announcement',mid,'New club meeting','A meeting has been scheduled. Open the secure meeting centre for details.','/dashboard/office/meetings/'||mid::text
 from public.profiles pr join auth.users u on u.id=pr.id
 where pr.membership_status in ('Active','Dues Paid') and u.deleted_at is null and (u.banned_until is null or u.banned_until<=now())
 and exists(select 1 from club_ops.test_accounts t where t.member=pr.id)=test_actor
 on conflict do nothing;
 end if;
 return mid;
end $$;
revoke all on function public.club_meeting_schedule_create(jsonb) from public,anon,authenticated;
grant execute on function public.club_meeting_schedule_create(jsonb) to authenticated;

create or replace function public.club_meeting_schedule_list() returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare actor uuid:=auth.uid(); elevated boolean:=coalesce(auth.jwt()->>'aal'='aal2',false);
begin
 if actor is null or public.finance_allowed() is not true or (public.is_admin() and not elevated) then raise exception 'Active membership required';end if;
 return coalesce((select jsonb_agg(jsonb_build_object('meeting_id',s.meeting_id,'title',s.title,'category',s.category,'start_at',s.start_at,'duration_minutes',s.duration_minutes,'format',s.format,'venue',s.venue,'provider',s.provider,'link_access',s.link_access,'chair',s.chair,'rsvp_enabled',s.rsvp_enabled,'started_at',s.started_at,'ended_at',s.ended_at,'stage',c.stage,
 'join_url',case when c.stage='Open' and s.ended_at is null and (s.link_access='Members' or public.club_meeting_document_allowed(s.meeting_id)) then s.join_url end,
 'my_rsvp',(select r.response from club_ops.meeting_rsvps r where r.meeting_id=s.meeting_id and r.member=actor),
 'attending',case when public.club_meeting_document_allowed(s.meeting_id) then (select count(*) from club_ops.meeting_rsvps r where r.meeting_id=s.meeting_id and r.response='Attending') end,
 'responses',case when public.club_meeting_document_allowed(s.meeting_id) then (select jsonb_object_agg(q.response,q.n) from (select r.response,count(*) n from club_ops.meeting_rsvps r where r.meeting_id=s.meeting_id group by r.response) q) end
 ) order by s.start_at) from club_ops.meeting_schedule s join club_ops.cases c on c.id=s.meeting_id where c.kind='Meeting'),'[]'::jsonb);
end $$;
revoke all on function public.club_meeting_schedule_list() from public,anon,authenticated;
grant execute on function public.club_meeting_schedule_list() to authenticated;

create or replace function public.club_meeting_rsvp(p_meeting uuid,p_response text) returns void
language plpgsql security definer set search_path='' as $$
declare actor uuid:=auth.uid();
begin
 if actor is null or public.finance_allowed() is not true or (public.is_admin() and (auth.jwt()->>'aal') is distinct from 'aal2') then raise exception 'Active membership required';end if;
 if p_response not in ('Attending','Tentative','Not attending','Apology') then raise exception 'Invalid response';end if;
 if not exists(select 1 from club_ops.meeting_schedule s join club_ops.cases c on c.id=s.meeting_id where s.meeting_id=p_meeting and s.rsvp_enabled and c.stage='Open' and s.started_at is null and s.ended_at is null and now()<s.start_at and (s.link_access='Members' or public.club_meeting_document_allowed(s.meeting_id))) then raise exception 'RSVP is unavailable';end if;
 insert into club_ops.meeting_rsvps(meeting_id,member,response) values(p_meeting,actor,p_response)
 on conflict(meeting_id,member) do update set response=excluded.response,updated_at=now();
end $$;
revoke all on function public.club_meeting_rsvp(uuid,text) from public,anon,authenticated;
grant execute on function public.club_meeting_rsvp(uuid,text) to authenticated;

create or replace function public.club_meeting_lifecycle(p_meeting uuid,p_action text) returns void
language plpgsql security definer set search_path='' as $$
begin
 if public.club_meeting_document_allowed(p_meeting) is not true then raise exception 'Verified meeting officer required';end if;
 perform from public.finance_control for update;
 perform 1 from club_ops.cases where id=p_meeting and kind='Meeting' and stage='Open' for update;
 if not found then raise exception 'Meeting is closed';end if;
 if p_action='start' then
 update club_ops.meeting_schedule set started_at=now() where meeting_id=p_meeting and started_at is null and ended_at is null;
 elsif p_action='end' then
 update club_ops.meeting_schedule set ended_at=now() where meeting_id=p_meeting and started_at is not null and ended_at is null;
 else raise exception 'Invalid lifecycle action';end if;
 if not found then raise exception 'Meeting state has changed';end if;
 insert into club_ops.history(actor,action,subject) values(auth.uid(),'Meeting '||p_action,p_meeting::text);
 update public.finance_control set revision=revision+1 where singleton is true;
end $$;
revoke all on function public.club_meeting_lifecycle(uuid,text) from public,anon,authenticated;
grant execute on function public.club_meeting_lifecycle(uuid,text) to authenticated;

create or replace function public.club_meeting_reminders() returns integer
language plpgsql security definer set search_path='' as $$
declare n integer;
begin
 insert into public.notifications(user_id,type,related_id,title,body,href)
 select p.id,'announcement',md5('meeting-reminder-'||s.meeting_id::text)::uuid,'Upcoming club meeting','A meeting is scheduled within the next 24 hours. Open the secure meeting centre to review details.','/dashboard/office/meetings/'||s.meeting_id::text
 from club_ops.meeting_schedule s join club_ops.cases c on c.id=s.meeting_id cross join public.profiles p join auth.users u on u.id=p.id
 where s.reminders and s.start_at>now() and s.start_at<=now()+interval '24 hours' and c.stage='Open' and s.started_at is null and s.ended_at is null
 and p.membership_status in ('Active','Dues Paid') and u.deleted_at is null and (u.banned_until is null or u.banned_until<=now())
 and exists(select 1 from club_ops.test_accounts t where t.member=p.id)=exists(select 1 from club_ops.test_accounts t where t.member=c.author)
 on conflict do nothing;
 get diagnostics n=row_count;return n;
end $$;
revoke all on function public.club_meeting_reminders() from public,anon,authenticated;
grant execute on function public.club_meeting_reminders() to service_role;
