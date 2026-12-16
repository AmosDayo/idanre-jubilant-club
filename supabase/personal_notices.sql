-- Personal notices use the existing notification register and verified ledger, not a language service.
create table public.club_notice_preferences(
 id boolean primary key default true check(id),
 dues_reminders boolean not null default true,
 action_reminders boolean not null default true,
 weekly_briefings boolean not null default true
);
insert into public.club_notice_preferences(id) values(true);
alter table public.club_notice_preferences enable row level security;
revoke all on public.club_notice_preferences from public,anon,authenticated;
grant select,update on public.club_notice_preferences to authenticated;
grant select on public.club_notice_preferences to service_role;
create policy notice_preferences_read on public.club_notice_preferences for select to authenticated using(public.is_admin());
create policy notice_preferences_update on public.club_notice_preferences for update to authenticated using(public.is_admin()) with check(public.is_admin());
create function public.club_personal_notices() returns integer language plpgsql security definer set search_path='' as $$
declare d date:=(now() at time zone 'Africa/Lagos')::date; p date:=date_trunc('month',d)::date; w date:=date_trunc('week',d)::date; n integer:=0; added integer; pref public.club_notice_preferences%rowtype;
begin
 select * into pref from public.club_notice_preferences where id;
 if pref.dues_reminders then
 with live as(select e.* from public.finance_events e where e.kind in ('Dues','Levy','Payment') and e.period<=p and e.day<=d and not exists(select 1 from public.finance_events r where r.kind='Reverse' and r.target=e.seq)),
 balances as(select member,sum(case when kind='Payment' then -amount else amount end) as balance from live group by member having sum(case when kind='Payment' then -amount else amount end)>0)
 insert into public.notifications(user_id,type,related_id,title,body,href)
 select m.id,'announcement',md5('personal-balance-'||w::text)::uuid,'Membership payment reminder','Your recorded outstanding membership balance is ₦'||to_char(b.balance,'FM999,999,999,999,990.00')||' as of '||to_char(d,'DD Mon YYYY')||'. Please review your statement for the latest position.','/dashboard/ledger'
 from balances b join public.profiles m on m.id=b.member where m.membership_status in ('Active','Dues Paid') on conflict do nothing;
 get diagnostics added=row_count;n:=n+added;
 end if;
 if pref.action_reminders then
 insert into public.notifications(user_id,type,related_id,title,body,href)
 select a.user_id,'announcement',md5('action-'||a.id::text||'-'||w::text)::uuid,'Action item reminder','You have an assigned action due on '||to_char(a.due_date,'DD Mon YYYY')||'. Review your dashboard for details.','/dashboard'
 from public.pending_actions a join public.profiles m on m.id=a.user_id where a.due_date<=d and lower(a.status) in ('open','pending','in progress','in_progress') and m.membership_status in ('Active','Dues Paid') on conflict do nothing;
 get diagnostics added=row_count;n:=n+added;
 end if;
 if pref.weekly_briefings then
 insert into public.notifications(user_id,type,related_id,title,body,href)
 select m.id,'announcement',md5('review-brief-'||w::text)::uuid,'Membership review briefing',(select count(*) from public.profiles where membership_status='Pending')::text||' membership applications await review. Open the applications register to see the current position.','/admin/applications'
 from public.profiles m where m.role='admin' and exists(select 1 from public.profiles where membership_status='Pending') on conflict do nothing;
 get diagnostics added=row_count;n:=n+added;
 end if;
 return n;
end $$;
revoke all on function public.club_personal_notices() from public,anon,authenticated;
grant execute on function public.club_personal_notices() to service_role;
create function public.club_payment_notice() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if new.kind='Payment' and new.member is not null then
 insert into public.notifications(user_id,type,related_id,title,body,href)
 select p.id,'announcement',md5('payment-'||new.seq::text)::uuid,'Payment recorded','A payment of ₦'||to_char(new.amount,'FM999,999,999,999,990.00')||' has been recorded on your statement. Review your statement for the current balance.','/dashboard/ledger' from public.profiles p where p.id=new.member and p.membership_status in ('Active','Dues Paid') on conflict do nothing;
 elsif new.kind='Dues' and new.member is not null then
 insert into public.notifications(user_id,type,related_id,title,body,href)
 select p.id,'announcement',md5('charge-'||new.seq::text)::uuid,'Membership dues recorded','A membership charge of ₦'||to_char(new.amount,'FM999,999,999,999,990.00')||' has been recorded. Please review your statement.','/dashboard/ledger' from public.profiles p where p.id=new.member and p.membership_status in ('Active','Dues Paid') on conflict do nothing;
 end if;
 return new;
end $$;
revoke all on function public.club_payment_notice() from public,anon,authenticated;
create trigger club_ledger_notice after insert on public.finance_events for each row execute function public.club_payment_notice();
create function public.club_membership_notice() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if old.membership_status='Pending' and new.membership_status='Active' then
 insert into public.notifications(user_id,type,related_id,title,body,href) values(new.id,'announcement',md5('welcome-'||new.id::text)::uuid,'Welcome to Idanre Jubilant Club','Your membership has been approved. Visit your dashboard to review your profile, club activities and membership obligations.','/dashboard') on conflict do nothing;
 end if; return new;
end $$;
revoke all on function public.club_membership_notice() from public,anon,authenticated;
create trigger club_membership_welcome after update of membership_status on public.profiles for each row execute function public.club_membership_notice();
