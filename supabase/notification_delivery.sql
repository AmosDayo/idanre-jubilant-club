-- Canonical ledger notifications remain active, including reversals and payment links.
-- Do not delete historical notices or alter financial events.
drop trigger if exists alert_payment on public.finance_events;
drop trigger if exists club_ledger_notice on public.finance_events;

create table club_ops.meeting_whatsapp_consent(
 member uuid primary key references public.profiles(id) on delete cascade,
 phone text not null,consented_at timestamptz not null default now()
);
create table club_ops.notice_delivery_outbox(
 notification_id uuid not null references public.notifications(id) on delete cascade,
 channel text not null check(channel in ('email','meeting_whatsapp')),
 category text not null check(category in ('meeting','finance')),
 meeting_id uuid references club_ops.meeting_schedule(meeting_id) on delete cascade,
 status text not null default 'pending' check(status in ('pending','sending','accepted','failed','cancelled')),
 created_at timestamptz not null default now(),claimed_at timestamptz,finished_at timestamptz,
 provider_id text,
 primary key(notification_id,channel)
);
create index notice_delivery_pending on club_ops.notice_delivery_outbox(channel,created_at) where status='pending';
alter table club_ops.meeting_whatsapp_consent enable row level security;
alter table club_ops.notice_delivery_outbox enable row level security;
revoke all on club_ops.meeting_whatsapp_consent,club_ops.notice_delivery_outbox from public,anon,authenticated;

create or replace function club_ops.notice_phone(p text) returns text language sql immutable set search_path='' as $$
 select case when regexp_replace(coalesce(p,''),'[^0-9+]','','g') ~ '^0[0-9]{10}$'
 then '+234'||substring(regexp_replace(p,'[^0-9+]','','g') from 2)
 else regexp_replace(coalesce(p,''),'[^0-9+]','','g') end
$$;
revoke all on function club_ops.notice_phone(text) from public,anon,authenticated;

create or replace function public.club_meeting_whatsapp_preferences(p_enabled boolean default null) returns jsonb
language plpgsql security definer set search_path='' as $$
declare u uuid:=auth.uid(); phone_value text;
begin
 if u is null or not coalesce(public.finance_allowed(),false) then raise exception 'Active account required';end if;
 select club_ops.notice_phone(p.phone) into phone_value from public.profiles p where id=u;
 if p_enabled is true then
  if not public.club_delivery_eligible(u) or phone_value !~ '^\+[1-9][0-9]{7,14}$' then raise exception 'Add a valid international phone number';end if;
  insert into club_ops.meeting_whatsapp_consent(member,phone) values(u,phone_value) on conflict(member) do update set phone=excluded.phone,consented_at=now();
 elsif p_enabled is false then
  delete from club_ops.meeting_whatsapp_consent where member=u;
  update club_ops.notice_delivery_outbox o set status='cancelled',finished_at=now() from public.notifications n where o.notification_id=n.id and n.user_id=u and o.channel='meeting_whatsapp' and o.status='pending';
 end if;
 return jsonb_build_object('enabled',exists(select 1 from club_ops.meeting_whatsapp_consent c where c.member=u and c.phone=phone_value),'club_enabled',coalesce((select enabled from club_ops.whatsapp_config where singleton),false));
end $$;
revoke all on function public.club_meeting_whatsapp_preferences(boolean) from public,anon,authenticated;
grant execute on function public.club_meeting_whatsapp_preferences(boolean) to authenticated;

-- Only narrowly recognised operational notices enter this queue. No historical backfill.
create or replace function club_ops.queue_notice_delivery() returns trigger
language plpgsql security definer set search_path='' as $$
declare cat text; mid uuid;
begin
 if new.type<>'announcement' or public.club_delivery_eligible(new.user_id) is not true then return new;end if;
 if new.title in ('New club meeting','Upcoming club meeting') and new.href ~ '^/dashboard/office/meetings/[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$' then
  mid:=substring(new.href from '/meetings/(.*)$')::uuid;
  if not club_ops.meeting_member_eligible(mid,new.user_id) then return new;end if;
  cat:='meeting';
 elsif (new.title in ('Payment recorded','Refund completed','Financial transaction reversed') and new.href='/dashboard/ledger')
   or (new.title in ('New dues charged','New levy charged') and new.href ~ '^/dashboard/payments\?obligation=[0-9]+#submit-payment$')
   or (new.title in ('Payment awaiting verification','Payment submitted on your behalf','Payment submission reviewed','Online payment confirmed') and new.href='/dashboard/payments') then cat:='finance';
 else return new;end if;
 if exists(select 1 from public.profiles p join auth.users u on u.id=p.id where p.id=new.user_id and p.email_notifications_enabled and u.email_confirmed_at is not null and u.email is not null) then
  insert into club_ops.notice_delivery_outbox(notification_id,channel,category,meeting_id) values(new.id,'email',cat,mid) on conflict do nothing;
 end if;
 if cat='meeting' and exists(select 1 from club_ops.whatsapp_config where singleton and enabled) and exists(select 1 from club_ops.meeting_whatsapp_consent c join public.profiles p on p.id=c.member where c.member=new.user_id and c.phone=club_ops.notice_phone(p.phone)) then
  insert into club_ops.notice_delivery_outbox(notification_id,channel,category,meeting_id) values(new.id,'meeting_whatsapp',cat,mid) on conflict do nothing;
 end if;
 return new;
end $$;
revoke all on function club_ops.queue_notice_delivery() from public,anon,authenticated;
create trigger queue_notice_delivery after insert on public.notifications for each row execute function club_ops.queue_notice_delivery();

create or replace function club_ops.notice_delivery_allowed(p_notification uuid,p_channel text,p_meeting uuid) returns boolean
language sql stable set search_path='' as $$
 select exists(select 1 from public.notifications n join public.profiles p on p.id=n.user_id join auth.users u on u.id=p.id
 where n.id=p_notification and public.club_delivery_eligible(n.user_id)
 and (p_meeting is null or (club_ops.meeting_member_eligible(p_meeting,n.user_id) and exists(select 1 from club_ops.meeting_schedule s join club_ops.cases c on c.id=s.meeting_id where s.meeting_id=p_meeting and c.stage='Open' and s.ended_at is null)))
 and ((p_channel='email' and p.email_notifications_enabled and u.email_confirmed_at is not null and u.email is not null and n.email_sent_at is null)
 or (p_channel='meeting_whatsapp' and exists(select 1 from club_ops.whatsapp_config where singleton and enabled)
 and exists(select 1 from club_ops.meeting_whatsapp_consent w where w.member=p.id and w.phone=club_ops.notice_phone(p.phone)))));
$$;
revoke all on function club_ops.notice_delivery_allowed(uuid,text,uuid) from public,anon,authenticated;

-- Each row can be claimed once. Ambiguous provider outcomes require review, not blind resend.
create or replace function public.club_notice_delivery_claim(p_channel text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare claimed_rows jsonb;
begin
 if p_channel not in ('email','meeting_whatsapp') then raise exception 'Invalid delivery channel';end if;
 update club_ops.notice_delivery_outbox o set status='failed',finished_at=now() where o.channel=p_channel and o.status='sending' and o.claimed_at<now()-interval '1 hour';
 update club_ops.notice_delivery_outbox o set status='cancelled',finished_at=now() where o.channel=p_channel and o.status='pending'
 and (o.created_at<now()-interval '48 hours' or not club_ops.notice_delivery_allowed(o.notification_id,o.channel,o.meeting_id));
 with picked as (select o.notification_id from club_ops.notice_delivery_outbox o where o.channel=p_channel and o.status='pending' order by o.created_at,o.notification_id limit 20 for update skip locked),
 claimed as (update club_ops.notice_delivery_outbox o set status='sending',claimed_at=now() from picked q where o.notification_id=q.notification_id and o.channel=p_channel returning o.*)
 select coalesce(jsonb_agg(jsonb_build_object('id',c.notification_id,'category',c.category,'recipient',case when p_channel='email' then u.email else w.phone end)),'[]'::jsonb) into claimed_rows
 from claimed c join public.notifications n on n.id=c.notification_id join auth.users u on u.id=n.user_id left join club_ops.meeting_whatsapp_consent w on w.member=n.user_id;
 return claimed_rows;
end $$;
revoke all on function public.club_notice_delivery_claim(text) from public,anon,authenticated;
grant execute on function public.club_notice_delivery_claim(text) to service_role;

create or replace function public.club_notice_delivery_finish(p_id uuid,p_channel text,p_status text,p_provider_id text default null) returns void
language plpgsql security definer set search_path='' as $$
begin
 if p_channel not in ('email','meeting_whatsapp') or p_status not in ('accepted','failed') or (p_status='accepted' and coalesce(length(p_provider_id),0) not between 1 and 200) then raise exception 'Invalid delivery outcome';end if;
 update club_ops.notice_delivery_outbox set status=p_status,provider_id=case when p_status='accepted' then p_provider_id else null end,finished_at=now() where notification_id=p_id and channel=p_channel and status='sending';
 if found and p_channel='email' and p_status='accepted' then update public.notifications set email_sent_at=now() where id=p_id;end if;
end $$;
revoke all on function public.club_notice_delivery_finish(uuid,text,text,text) from public,anon,authenticated;
grant execute on function public.club_notice_delivery_finish(uuid,text,text,text) to service_role;

create or replace function public.club_notice_delivery_counts() returns jsonb language sql stable security definer set search_path='' as $$
 select coalesce(jsonb_object_agg(channel||':'||status,n),'{}'::jsonb) from (select channel,status,count(*) n from club_ops.notice_delivery_outbox group by channel,status) q
$$;
revoke all on function public.club_notice_delivery_counts() from public,anon,authenticated;
grant execute on function public.club_notice_delivery_counts() to service_role;

-- Existing financial WhatsApp queue also requires a top-level data-modifying CTE.
CREATE OR REPLACE FUNCTION public.club_whatsapp_claim()
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare claimed_rows jsonb;
begin
 if not exists(select 1 from club_ops.whatsapp_config where singleton and enabled) then return '[]'::jsonb;end if;
 update club_ops.whatsapp_outbox q set status='cancelled' where status='pending' and (not exists(select 1 from club_ops.whatsapp_consent c join public.profiles p on p.id=c.member where c.member=q.member and c.phone=case when regexp_replace(coalesce(p.phone,''),'[^0-9+]','','g') ~ '^0[0-9]{10}$' then '+234'||substring(regexp_replace(p.phone,'[^0-9+]','','g') from 2) else regexp_replace(coalesce(p.phone,''),'[^0-9+]','','g') end and p.membership_status in ('Active','Dues Paid')) or exists(select 1 from club_ops.test_accounts where member=q.member) or not exists(select 1 from club_ops.official_finance_events where seq=q.seq) or exists(select 1 from public.finance_events where kind='Reverse' and target=q.seq));
 with picked as (select seq from club_ops.whatsapp_outbox where status='pending' and next_attempt<=now() order by seq limit 10 for update skip locked), claimed as (update club_ops.whatsapp_outbox q set status='sending',attempts=attempts+1 from picked where q.seq=picked.seq returning q.*) select coalesce(jsonb_agg(to_jsonb(c)||jsonb_build_object('phone',p.phone)),'[]') into claimed_rows from claimed c join club_ops.whatsapp_consent p on p.member=c.member;
 return claimed_rows;
end $function$;
revoke all on function public.club_whatsapp_claim() from public,anon,authenticated;
grant execute on function public.club_whatsapp_claim() to service_role;
