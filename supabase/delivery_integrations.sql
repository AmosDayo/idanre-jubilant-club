-- Additive, service-only receipt and push records. No ledger posting authority.
create table if not exists public.club_gateway_payments(
 id uuid primary key,member uuid references public.profiles(id) on delete set null,
 reference text not null unique check(reference ~ '^ijc-[a-f0-9-]{36}$'),
 obligation_seq bigint not null,period date not null,amount_kobo bigint not null check(amount_kobo between 1 and 999999999999),
 state text not null default 'initializing' check(state in ('initializing','initialized','verified','submitted','review_required','failed')),
 checkout_url text,paid_on date,verified_at timestamptz,submission_id uuid,created_at timestamptz not null default now()
);
create unique index if not exists club_gateway_open_obligation on public.club_gateway_payments(member,obligation_seq)
 where state in ('initializing','initialized','verified','review_required');
alter table public.club_gateway_payments enable row level security;
revoke all on public.club_gateway_payments from public,anon,authenticated;
grant select,insert,update on public.club_gateway_payments to service_role;

create table if not exists public.club_push_subscriptions(
 endpoint text primary key check(length(endpoint) between 10 and 2048),
 member uuid not null references public.profiles(id) on delete cascade,
 p256dh text not null,auth_key text not null,
 created_at timestamptz not null default now(),last_notified_at timestamptz not null default now(),last_attempt_day date
);
alter table public.club_push_subscriptions enable row level security;
revoke all on public.club_push_subscriptions from public,anon,authenticated;
grant select,insert,update,delete on public.club_push_subscriptions to service_role;
create or replace function public.club_delivery_eligible(p_member uuid) returns boolean
language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.profiles p join auth.users u on u.id=p.id
 where p.id=p_member and p.membership_status in ('Active','Dues Paid')
 and u.deleted_at is null and (u.banned_until is null or u.banned_until<=now())
 and not exists(select 1 from club_ops.test_accounts t where t.member=p.id));
$$;
revoke all on function public.club_delivery_eligible(uuid) from public,anon,authenticated;
grant execute on function public.club_delivery_eligible(uuid) to service_role;
create or replace function public.club_claim_push_notices() returns table(endpoint text,p256dh text,auth_key text)
language plpgsql security definer set search_path='' as $$
declare d date:=(now() at time zone 'Africa/Lagos')::date;
begin
 return query with claim as(
 select s.endpoint from public.club_push_subscriptions s
 where s.last_attempt_day is distinct from d and public.club_delivery_eligible(s.member)
 and exists(select 1 from public.notifications n where n.user_id=s.member and n.read_at is null and n.created_at>s.last_notified_at)
 order by s.last_notified_at limit 50 for update of s skip locked
 ), marked as(
 update public.club_push_subscriptions s set last_attempt_day=d,last_notified_at=now()
 from claim c where s.endpoint=c.endpoint returning s.endpoint,s.p256dh,s.auth_key
 ) select m.endpoint,m.p256dh,m.auth_key from marked m;
end $$;
revoke all on function public.club_claim_push_notices() from public,anon,authenticated;
grant execute on function public.club_claim_push_notices() to service_role;
