-- Existing preferences preserved. New applications disclose the default and can decline.
alter table club_ops.birthday_sharing enable row level security;
create table club_ops.birthday_notice_opt_out(member uuid primary key references public.profiles(id) on delete cascade);
create table club_ops.birthday_wishes(
 id uuid primary key default gen_random_uuid(), celebrant uuid not null references public.profiles(id) on delete cascade,
 sender uuid not null references public.profiles(id) on delete cascade, celebration_year integer not null,
 reaction text not null check(reaction in ('🎉','🎂','❤️','🙏')), message text not null check(char_length(message)<=300),
 created_at timestamptz not null default now(), unique(celebrant,sender,celebration_year),check(celebrant<>sender)
);
alter table club_ops.birthday_notice_opt_out enable row level security;
alter table club_ops.birthday_wishes enable row level security;
revoke all on club_ops.birthday_notice_opt_out,club_ops.birthday_wishes from public,anon,authenticated,service_role;
create index birthday_wishes_sender_idx on club_ops.birthday_wishes(sender);
alter table public.notifications drop constraint notifications_type_check;
alter table public.notifications add constraint notifications_type_check check(type in ('event','event_update','event_reminder','event_cancelled','event_rsvp','announcement','meeting_action','birthday','birthday_wish'));
alter table club_ops.notice_delivery_outbox drop constraint notice_delivery_outbox_category_check;
alter table club_ops.notice_delivery_outbox add constraint notice_delivery_outbox_category_check check(category in ('meeting','finance','birthday'));
alter table public.club_automation_runs add column birthday_notices integer check(birthday_notices>=0);
create function club_ops.initial_birthday_preference() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if exists(select 1 from auth.users u where u.id=new.id and u.raw_user_meta_data->>'birthday_policy'='v2' and u.raw_user_meta_data->'birthday_sharing'='true'::jsonb) then
   insert into club_ops.birthday_sharing(member) values(new.id) on conflict do nothing;
 end if;
 return new;
end; $$;
revoke all on function club_ops.initial_birthday_preference() from public,anon,authenticated,service_role;
create trigger birthday_preference_on_profile after insert on public.profiles for each row execute function club_ops.initial_birthday_preference();
create function club_ops.birthday_occurrence(p_birth date,p_year integer) returns date language sql immutable strict set search_path='' as $$
 select make_date(p_year,extract(month from p_birth)::int,least(extract(day from p_birth)::int,extract(day from (make_date(p_year,extract(month from p_birth)::int,1)+interval '1 month - 1 day'))::int));
$$;
revoke all on function club_ops.birthday_occurrence(date,integer) from public,anon,authenticated,service_role;
create function club_ops.celebration_rows(p_today date) returns table(member uuid,name text,day text,occurrence date) language sql stable set search_path='' as $$
 select p.id,p.full_name,to_char(p.date_of_birth,'DD Mon'),case when x.d<p_today then club_ops.birthday_occurrence(p.date_of_birth,extract(year from p_today)::int+1) else x.d end
 from public.profiles p join club_ops.birthday_sharing s on s.member=p.id
 cross join lateral (select club_ops.birthday_occurrence(p.date_of_birth,extract(year from p_today)::int) as d) x
 where public.club_delivery_eligible(p.id) and p.date_of_birth is not null and isfinite(p.date_of_birth) and p.date_of_birth<=p_today;
$$;
revoke all on function club_ops.celebration_rows(date) from public,anon,authenticated,service_role;
create function public.club_birthday_preferences(p_share boolean default null,p_notices boolean default null) returns jsonb language plpgsql security definer set search_path='' as $$
declare viewer uuid:=auth.uid();
begin
 if viewer is null or not exists(select 1 from public.profiles where id=viewer) then raise exception 'Sign in required'; end if;
 if p_share is true then insert into club_ops.birthday_sharing(member) values(viewer) on conflict do nothing;
 elsif p_share is false then delete from club_ops.birthday_sharing where member=viewer;end if;
 if p_notices is false then insert into club_ops.birthday_notice_opt_out(member) values(viewer) on conflict do nothing;
 elsif p_notices is true then delete from club_ops.birthday_notice_opt_out where member=viewer;end if;
 return jsonb_build_object('sharing',exists(select 1 from club_ops.birthday_sharing where member=viewer),'has_date',exists(select 1 from public.profiles where id=viewer and date_of_birth is not null),'notices',not exists(select 1 from club_ops.birthday_notice_opt_out where member=viewer));
end; $$;
revoke all on function public.club_birthday_preferences(boolean,boolean) from public,anon,authenticated,service_role;
grant execute on function public.club_birthday_preferences(boolean,boolean) to authenticated;
create function public.club_birthday_centre() returns jsonb language plpgsql stable security definer set search_path='' as $$
declare viewer uuid:=auth.uid();d date:=(now() at time zone 'Africa/Lagos')::date;
begin
 if viewer is null or not coalesce(public.finance_allowed(),false) or exists(select 1 from club_ops.test_accounts where member=viewer) then raise exception 'Membership required';end if;
 return jsonb_build_object('today',d,'birthdays',coalesce((select jsonb_agg(jsonb_build_object('member',r.member,'name',r.name,'day',r.day,'next_date',r.occurrence,'mine',r.member=viewer,'sent',exists(select 1 from club_ops.birthday_wishes w where w.celebrant=r.member and w.sender=viewer and w.celebration_year=extract(year from d)::int)) order by r.occurrence,r.name,r.member) from club_ops.celebration_rows(d) r),'[]'::jsonb),
 'wishes',coalesce((select jsonb_agg(jsonb_build_object('id',w.id,'name',p.full_name,'reaction',w.reaction,'message',w.message,'year',w.celebration_year) order by w.created_at desc,w.id desc) from (select * from club_ops.birthday_wishes where celebrant=viewer order by created_at desc,id desc limit 100) w join public.profiles p on p.id=w.sender),'[]'::jsonb));
end; $$;
revoke all on function public.club_birthday_centre() from public,anon,authenticated,service_role;
grant execute on function public.club_birthday_centre() to authenticated;
create or replace function public.club_birthdays(opt_in boolean default null) returns jsonb language plpgsql security definer set search_path='' as $$
declare d date:=(now() at time zone 'Africa/Lagos')::date;
begin
 if auth.uid() is null or not coalesce(public.finance_allowed(),false) or exists(select 1 from club_ops.test_accounts where member=auth.uid()) then raise exception 'Membership required';end if;
 if opt_in is not null then perform public.club_birthday_preferences(opt_in,null);end if;
 return coalesce((select jsonb_agg(jsonb_build_object('name',r.name,'day',r.day,'mine',r.member=auth.uid()) order by r.occurrence,r.name) from club_ops.celebration_rows(d) r),'[]'::jsonb);
end; $$;
create function public.club_send_birthday_wish(p_member uuid,p_reaction text,p_message text default '') returns boolean language plpgsql security definer set search_path='' as $$
declare viewer uuid:=auth.uid();d date:=(now() at time zone 'Africa/Lagos')::date;y integer:=extract(year from d)::int;wish uuid;
begin
 if viewer is null or viewer=p_member or not public.club_delivery_eligible(viewer) or not coalesce(public.finance_allowed(),false) or p_reaction is null or p_reaction not in ('🎉','🎂','❤️','🙏') or char_length(coalesce(p_message,''))>300 then raise exception 'Wish unavailable';end if;
 if not exists(select 1 from club_ops.celebration_rows(d) where member=p_member and occurrence=d) then raise exception 'Celebration unavailable';end if;
 insert into club_ops.birthday_wishes(celebrant,sender,celebration_year,reaction,message) values(p_member,viewer,y,p_reaction,btrim(coalesce(p_message,''))) on conflict(celebrant,sender,celebration_year) do nothing returning id into wish;
 if wish is null then return false;end if;
 if not exists(select 1 from club_ops.birthday_notice_opt_out where member=p_member) then
 insert into public.notifications(user_id,type,related_id,title,body,href) values(p_member,'birthday_wish',wish,'You received a birthday wish','A club member sent you a birthday wish. Open your private celebrations inbox.','/dashboard/community#birthday-wishes') on conflict do nothing;
 end if;
 return true;
end; $$;
revoke all on function public.club_send_birthday_wish(uuid,text,text) from public,anon,authenticated,service_role;
grant execute on function public.club_send_birthday_wish(uuid,text,text) to authenticated;
create function public.club_birthday_notices() returns integer language plpgsql security definer set search_path='' as $$
declare d date:=(now() at time zone 'Africa/Lagos')::date;n integer;
begin
 with inserted as (
  insert into public.notifications(user_id,type,related_id,title,body,href)
  select p.id,'birthday',md5('birthday-v2:'||b.member::text||':'||extract(year from d)::text)::uuid,
   case when p.id=b.member then 'Happy birthday!' else 'Celebrate a club birthday' end,
   case when p.id=b.member then 'Happy birthday, '||b.name||'! The club wishes you joy, health and many more wonderful years.' else 'Today is '||b.name||'''s birthday. Join the club in celebrating this special day.' end,
   '/dashboard/community#birthday-'||b.member::text
  from club_ops.celebration_rows(d) b cross join public.profiles p
  where b.occurrence=d and public.club_delivery_eligible(p.id) and not exists(select 1 from club_ops.birthday_notice_opt_out o where o.member=p.id)
  on conflict(user_id,type,related_id) do nothing returning id,user_id
 ), queued as (
  insert into club_ops.notice_delivery_outbox(notification_id,channel,category)
  select i.id,'email','birthday' from inserted i join public.profiles p on p.id=i.user_id join auth.users u on u.id=i.user_id
  where p.email_notifications_enabled and u.email_confirmed_at is not null and u.email is not null
  on conflict do nothing returning notification_id
 ) select count(*)::integer into n from inserted;
 return n;
end; $$;
revoke all on function public.club_birthday_notices() from public,anon,authenticated,service_role;
grant execute on function public.club_birthday_notices() to service_role;
create or replace function club_ops.notice_delivery_allowed(p_notification uuid,p_channel text,p_meeting uuid) returns boolean language sql stable set search_path='' as $$
 select exists(select 1 from public.notifications n join public.profiles p on p.id=n.user_id join auth.users u on u.id=p.id
 where n.id=p_notification and public.club_delivery_eligible(n.user_id)
 and (n.type<>'birthday' or (p_channel='email' and not exists(select 1 from club_ops.birthday_notice_opt_out o where o.member=n.user_id) and exists(select 1 from club_ops.celebration_rows((n.created_at at time zone 'Africa/Lagos')::date) b where b.occurrence=(n.created_at at time zone 'Africa/Lagos')::date and n.related_id=md5('birthday-v2:'||b.member::text||':'||extract(year from b.occurrence)::text)::uuid)))
 and (p_meeting is null or (club_ops.meeting_member_eligible(p_meeting,n.user_id) and exists(select 1 from club_ops.meeting_schedule s join club_ops.cases c on c.id=s.meeting_id where s.meeting_id=p_meeting and c.stage='Open' and s.ended_at is null)))
 and ((p_channel='email' and p.email_notifications_enabled and u.email_confirmed_at is not null and u.email is not null and n.email_sent_at is null)
 or (p_channel='meeting_whatsapp' and exists(select 1 from club_ops.whatsapp_config where singleton and enabled)
 and exists(select 1 from club_ops.meeting_whatsapp_consent w where w.member=p.id and w.phone=club_ops.notice_phone(p.phone)))));
$$;
