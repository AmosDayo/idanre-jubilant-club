-- Financial WhatsApp infrastructure, disabled until configured. No historic queue backfill.
create table club_ops.whatsapp_config(singleton boolean primary key default true check(singleton),enabled boolean not null default false);
insert into club_ops.whatsapp_config default values;
create table club_ops.whatsapp_consent(member uuid primary key references public.profiles(id) on delete cascade,phone text not null,consented_at timestamptz not null default now());
create table club_ops.whatsapp_outbox(seq bigint primary key references public.finance_events(seq) on delete cascade,member uuid not null references public.profiles(id) on delete cascade,kind text not null,amount numeric not null,period date,status text not null default 'pending' check(status in ('pending','sending','accepted','failed','cancelled')),attempts int not null default 0,next_attempt timestamptz not null default now(),provider_id text);
alter table club_ops.whatsapp_config enable row level security;
alter table club_ops.whatsapp_consent enable row level security;
alter table club_ops.whatsapp_outbox enable row level security;
revoke all on club_ops.whatsapp_config,club_ops.whatsapp_consent,club_ops.whatsapp_outbox from public,anon,authenticated;
create function public.club_whatsapp_preferences(p_enabled boolean default null) returns jsonb language plpgsql security definer set search_path='' as $$
declare u uuid:=auth.uid(); p text;
begin
 if u is null or not coalesce(public.finance_allowed(),false) then raise exception 'Active account required';end if;
 select phone into p from public.profiles where id=u;
 p:=regexp_replace(coalesce(p,''),'[^0-9+]','','g');
 if p ~ '^0[0-9]{10}$' then p:='+234'||substring(p from 2); end if;
 if p_enabled is true then
 if p !~ '^\+[1-9][0-9]{7,14}$' then raise exception 'Add a valid international phone number in profile settings';end if;
 insert into club_ops.whatsapp_consent(member,phone) values(u,p) on conflict(member) do update set phone=excluded.phone,consented_at=now();
 elsif p_enabled is false then
 delete from club_ops.whatsapp_consent where member=u;
 update club_ops.whatsapp_outbox set status='cancelled' where member=u and status='pending';
 end if;
 return jsonb_build_object('enabled',exists(select 1 from club_ops.whatsapp_consent where member=u and phone=p));
end $$;
create function public.club_whatsapp_admin(p_enabled boolean default null) returns jsonb language plpgsql security definer set search_path='' as $$
begin
 if auth.uid() is null or not coalesce(public.is_admin(),false) or (auth.jwt()->>'aal') is distinct from 'aal2' then raise exception 'Verified administrator required';end if;
 if p_enabled is not null then update club_ops.whatsapp_config set enabled=p_enabled where singleton; if not p_enabled then update club_ops.whatsapp_outbox set status='cancelled' where status='pending';end if; end if;
 return jsonb_build_object('enabled',(select enabled from club_ops.whatsapp_config where singleton),'counts',(select coalesce(jsonb_object_agg(status,n),'{}') from (select status,count(*) n from club_ops.whatsapp_outbox group by status) s));
end $$;
revoke all on function public.club_whatsapp_preferences(boolean),public.club_whatsapp_admin(boolean) from public,anon;
grant execute on function public.club_whatsapp_preferences(boolean),public.club_whatsapp_admin(boolean) to authenticated;
create function club_ops.queue_whatsapp_finance() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if new.kind in ('Dues','Levy','Payment','Refund') and new.member is not null and exists(select 1 from club_ops.whatsapp_config where singleton and enabled) and exists(select 1 from club_ops.whatsapp_consent where member=new.member) and not exists(select 1 from club_ops.test_accounts where member in (new.member,new.actor)) and exists(select 1 from club_ops.official_finance_events where seq=new.seq) then
 insert into club_ops.whatsapp_outbox(seq,member,kind,amount,period) values(new.seq,new.member,new.kind,new.amount,new.period) on conflict do nothing;
 end if;
 return new;
end $$;
revoke all on function club_ops.queue_whatsapp_finance() from public,anon,authenticated;
create trigger queue_whatsapp_finance after insert on public.finance_events for each row execute function club_ops.queue_whatsapp_finance();
-- Claim once under row locks; uncertain sends are never retried automatically.
create function public.club_whatsapp_claim() returns jsonb language plpgsql security definer set search_path='' as $$
begin
 if not exists(select 1 from club_ops.whatsapp_config where singleton and enabled) then return '[]'::jsonb;end if;
 update club_ops.whatsapp_outbox q set status='cancelled' where status='pending' and (not exists(select 1 from club_ops.whatsapp_consent c join public.profiles p on p.id=c.member where c.member=q.member and c.phone=case when regexp_replace(coalesce(p.phone,''),'[^0-9+]','','g') ~ '^0[0-9]{10}$' then '+234'||substring(regexp_replace(p.phone,'[^0-9+]','','g') from 2) else regexp_replace(coalesce(p.phone,''),'[^0-9+]','','g') end and p.membership_status in ('Active','Dues Paid')) or exists(select 1 from club_ops.test_accounts where member=q.member) or not exists(select 1 from club_ops.official_finance_events where seq=q.seq) or exists(select 1 from public.finance_events where kind='Reverse' and target=q.seq));
 return (with picked as (select seq from club_ops.whatsapp_outbox where status='pending' and next_attempt<=now() order by seq limit 10 for update skip locked), claimed as (update club_ops.whatsapp_outbox q set status='sending',attempts=attempts+1 from picked where q.seq=picked.seq returning q.*) select coalesce(jsonb_agg(to_jsonb(c)||jsonb_build_object('phone',p.phone)),'[]') from claimed c join club_ops.whatsapp_consent p on p.member=c.member);
end $$;
create function public.club_whatsapp_finish(p_seq bigint,p_status text,p_provider_id text default null) returns void language plpgsql security definer set search_path='' as $$
begin
 if p_status not in ('accepted','failed','pending') then raise exception 'Invalid outcome';end if;
 update club_ops.whatsapp_outbox set status=case when p_status='pending' and attempts>=3 then 'failed' else p_status end,provider_id=p_provider_id,next_attempt=now()+interval '1 hour' where seq=p_seq and status='sending';
end $$;
revoke all on function public.club_whatsapp_claim(),public.club_whatsapp_finish(bigint,text,text) from public,anon,authenticated;
grant execute on function public.club_whatsapp_claim(),public.club_whatsapp_finish(bigint,text,text) to service_role;
-- Transactional member notifications. No historical backfill.
create or replace function club_ops.notify_finance_event() returns trigger language plpgsql security definer set search_path='' as $$
declare e public.finance_events%rowtype; recipient uuid; label text; amount numeric; message text;
begin
 e:=new;
 if new.kind='Reverse' then select * into e from public.finance_events where seq=new.target; end if;
 recipient:=e.member;
 if recipient is null or new.kind not in ('Dues','Levy','Payment','Refund','Reverse') then return new; end if;
 label:=case new.kind when 'Dues' then 'New dues charged' when 'Levy' then 'New levy charged' when 'Payment' then 'Payment recorded' when 'Refund' then 'Refund completed' else 'Financial transaction reversed' end;
 amount:=e.amount;
 message:='₦'||to_char(amount,'FM999,999,999,999,990.00')||case new.kind when 'Dues' then ' has been charged as dues.' when 'Levy' then ' has been charged as a levy.' when 'Payment' then ' has been posted to your statement.' when 'Refund' then ' has been recorded as a refund.' else ' from the original transaction has been reversed.' end||case when e.period is not null then ' Billing period: '||to_char(e.period,'Mon YYYY')||'.' else '' end||' Ledger reference: IJC-'||new.seq||'.';
 insert into public.notifications(user_id,type,related_id,title,body,href) values(recipient,'announcement',md5('finance-ledger-'||new.seq::text)::uuid,label,message,case when new.kind in ('Dues','Levy') then '/dashboard/payments?obligation='||new.seq::text||'#submit-payment' else '/dashboard/ledger' end) on conflict do nothing;
 return new;
end $$;
revoke all on function club_ops.notify_finance_event() from public,anon,authenticated;
drop trigger if exists notify_finance_event on public.finance_events;
create trigger notify_finance_event after insert on public.finance_events for each row execute function club_ops.notify_finance_event();
