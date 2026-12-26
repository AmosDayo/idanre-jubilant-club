create table club_ops.confirmation_renewal_limits (
  user_id uuid primary key references auth.users(id) on delete cascade,
  last_requested_at timestamptz not null,
  window_started_at timestamptz not null,
  requests integer not null check (requests between 1 and 5)
);
alter table club_ops.confirmation_renewal_limits enable row level security;
revoke all on club_ops.confirmation_renewal_limits from public, anon, authenticated, service_role;
create function public.club_claim_confirmation_renewal(p_email text, p_issued_at timestamptz default null)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  member_id uuid;
  claimed uuid;
  ts timestamptz := clock_timestamp();
begin
  if p_email is null or length(p_email) > 254 then return false; end if;
  select u.id into member_id
  from auth.users u join public.profiles p on p.id=u.id
  where lower(u.email)=lower(trim(p_email))
    and u.email_confirmed_at is null and u.deleted_at is null
    and (u.banned_until is null or u.banned_until <= ts)
    and not u.is_sso_user
    and p.role in ('member','admin')
    and p.membership_status in ('Pending','Active')
    and (p_issued_at is null or u.created_at <= p_issued_at + interval '15 minutes')
    and (u.confirmation_sent_at is null or u.confirmation_sent_at <= ts - interval '5 minutes')
  for update of u;
  if member_id is null then return false; end if;
  insert into club_ops.confirmation_renewal_limits as limits(user_id,last_requested_at,window_started_at,requests)
  values(member_id,ts,ts,1)
  on conflict(user_id) do update
    set last_requested_at=ts,
        window_started_at=case when limits.window_started_at <= ts-interval '24 hours' then ts else limits.window_started_at end,
        requests=case when limits.window_started_at <= ts-interval '24 hours' then 1 else limits.requests+1 end
    where limits.last_requested_at <= ts-interval '5 minutes'
      and (limits.window_started_at <= ts-interval '24 hours' or limits.requests<5)
  returning user_id into claimed;
  return claimed is not null;
end;
$$;
revoke all on function public.club_claim_confirmation_renewal(text,timestamptz) from public, anon, authenticated;
grant execute on function public.club_claim_confirmation_renewal(text,timestamptz) to service_role;
comment on function public.club_claim_confirmation_renewal(text,timestamptz) is 'Service-only atomic reservation for existing unconfirmed, eligible accounts; five-minute cooldown and five renewal attempts per 24 hours.';
