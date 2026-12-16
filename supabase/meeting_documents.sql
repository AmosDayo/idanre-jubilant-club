create table public.club_meeting_drafts(
 meeting_id uuid primary key references club_ops.cases(id) on delete cascade,
 transcript text not null default '' check(length(transcript)<=200000),
 minutes text not null default '' check(length(minutes)<=12000),
 actions text not null default '' check(length(actions)<=12000),
 updated_at timestamptz not null default now(),
 updated_by uuid not null references public.profiles(id)
);
alter table public.club_meeting_drafts enable row level security;
revoke all on public.club_meeting_drafts from public,anon,authenticated;
grant select on public.club_meeting_drafts to authenticated;
create function public.club_meeting_document_allowed(p_meeting uuid) returns boolean language sql stable security definer set search_path='' as $$
 select auth.uid() is not null and coalesce(auth.jwt()->>'aal'='aal2',false)
 and public.finance_allowed() and (public.is_admin() or club_ops.permission_key() in ('secretary','president'))
 and exists(select 1 from club_ops.cases where id=p_meeting and kind='Meeting')
$$;
revoke all on function public.club_meeting_document_allowed(uuid) from public,anon,authenticated;
grant execute on function public.club_meeting_document_allowed(uuid) to authenticated;
create policy meeting_draft_read on public.club_meeting_drafts for select to authenticated using(public.club_meeting_document_allowed(meeting_id));
create function public.club_meeting_save_draft(p_meeting uuid,p_transcript text,p_minutes text,p_actions text,p_expected timestamptz default null) returns timestamptz language plpgsql security definer set search_path='' as $$
declare previous timestamptz; saved timestamptz;
begin
 if not public.club_meeting_document_allowed(p_meeting) then raise exception 'Verified meeting officer required'; end if;
 perform pg_advisory_xact_lock(hashtextextended(p_meeting::text,0));
 select updated_at into previous from public.club_meeting_drafts where meeting_id=p_meeting;
 if previous is distinct from p_expected then raise exception 'Draft changed. Reload before saving'; end if;
 insert into public.club_meeting_drafts(meeting_id,transcript,minutes,actions,updated_by) values(p_meeting,coalesce(p_transcript,''),coalesce(p_minutes,''),coalesce(p_actions,''),auth.uid())
 on conflict(meeting_id) do update set transcript=excluded.transcript,minutes=excluded.minutes,actions=excluded.actions,updated_by=excluded.updated_by,updated_at=clock_timestamp() returning updated_at into saved;
 return saved;
end $$;
revoke all on function public.club_meeting_save_draft(uuid,text,text,text,timestamptz) from public,anon,authenticated;
grant execute on function public.club_meeting_save_draft(uuid,text,text,text,timestamptz) to authenticated;
