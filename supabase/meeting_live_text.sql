-- Text-only live meeting sections. No binary or storage path is accepted.
create table public.club_meeting_live_sections(
 id uuid primary key default gen_random_uuid(),
 meeting_id uuid not null references club_ops.cases(id) on delete cascade,
 requested_by uuid not null references public.profiles(id) on delete cascade,
 session_id uuid not null,seq integer not null check(seq between 0 and 1000),
 offset_seconds integer not null check(offset_seconds between 0 and 5400),
 duration_seconds integer not null check(duration_seconds between 1 and 10),
 source_language text not null check(source_language in ('en','yo','pcm')),
 target_language text not null check(target_language in ('en','yo','pcm')),
 status text not null default 'processing' check(status in ('processing','complete','failed')),
 transcript text check(char_length(transcript)<=6000),
 translation text check(char_length(translation)<=12000),
 created_at timestamptz not null default now(),
 unique(meeting_id,requested_by,session_id,seq)
);
alter table public.club_meeting_live_sections enable row level security;
revoke all on public.club_meeting_live_sections from public,anon,authenticated;
grant select on public.club_meeting_live_sections to authenticated;
grant select,insert,update on public.club_meeting_live_sections to service_role;
create policy meeting_live_text_read on public.club_meeting_live_sections for select to authenticated using(public.club_meeting_document_allowed(meeting_id));
create function public.club_reserve_live_section(p_meeting uuid,p_user uuid,p_session uuid,p_seq integer,p_offset integer,p_duration integer,p_source text,p_target text) returns setof public.club_meeting_live_sections language plpgsql security definer set search_path='' as $$
declare existing public.club_meeting_live_sections;
begin
 perform pg_advisory_xact_lock(hashtextextended(p_user::text,8372));
 if not exists(select 1 from public.profiles p join auth.users u on u.id=p.id where p.id=p_user and u.deleted_at is null and (u.banned_until is null or u.banned_until<=now()) and (p.role='admin' or (p.membership_status in ('Active','Dues Paid') and public.club_meeting_worker_allowed(p.id)))) then return;end if;
 if not exists(select 1 from club_ops.cases where id=p_meeting and kind='Meeting' and stage='Open') then return;end if;
 select * into existing from public.club_meeting_live_sections where meeting_id=p_meeting and requested_by=p_user and session_id=p_session and seq=p_seq;
 if found then
  if existing.status='complete' and existing.offset_seconds=p_offset and existing.duration_seconds=p_duration and existing.source_language=p_source and existing.target_language=p_target then return next existing;end if;
  return;
 end if;
 if (select count(*) from public.club_meeting_live_sections where requested_by=p_user and created_at>now()-interval '1 minute')>=12 then return;end if;
 if (select count(*) from public.club_meeting_live_sections where requested_by=p_user and status='processing' and created_at>now()-interval '2 minutes')>=3 then return;end if;
 return query insert into public.club_meeting_live_sections(meeting_id,requested_by,session_id,seq,offset_seconds,duration_seconds,source_language,target_language)
 values(p_meeting,p_user,p_session,p_seq,p_offset,p_duration,p_source,p_target) returning *;
end $$;
revoke all on function public.club_reserve_live_section(uuid,uuid,uuid,integer,integer,integer,text,text) from public,anon,authenticated;
grant execute on function public.club_reserve_live_section(uuid,uuid,uuid,integer,integer,integer,text,text) to service_role;
-- Deny any new recording objects even from a stale installed client.
create policy meeting_recording_no_new_audio on storage.objects as restrictive for insert to anon,authenticated with check(bucket_id<>'meeting-recordings');
create policy meeting_recording_no_audio_update on storage.objects as restrictive for update to anon,authenticated using(bucket_id<>'meeting-recordings') with check(bucket_id<>'meeting-recordings');
