begin;

create table club_ops.test_invitation_reservations (
  nonce uuid primary key default gen_random_uuid(),
  email text not null,
  requested_by uuid not null,
  expires_at timestamptz not null default now() + interval '15 minutes'
);

alter table club_ops.test_invitation_reservations enable row level security;
revoke all on club_ops.test_invitation_reservations from public, anon, authenticated, service_role;

create function public.club_prepare_test_invitation(p_email text, p_actor uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  invite_nonce uuid;
begin
  if not exists (select 1 from public.profiles where id = p_actor and role = 'admin') then
    raise exception 'Administrator required';
  end if;
  delete from club_ops.test_invitation_reservations where expires_at <= now();
  insert into club_ops.test_invitation_reservations(email, requested_by)
  values (lower(trim(p_email)), p_actor)
  returning nonce into invite_nonce;
  return invite_nonce;
end;
$$;

revoke all on function public.club_prepare_test_invitation(text, uuid) from public, anon, authenticated;
grant execute on function public.club_prepare_test_invitation(text, uuid) to service_role;

create function club_ops.classify_test_invitation()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  actor uuid;
  lifespan integer;
begin
  -- An account's metadata alone cannot make it a test account. Only a live
  -- reservation created by the verified administrator's server can do so.
  delete from club_ops.test_invitation_reservations r
  using auth.users u
  where u.id = new.id
    and r.nonce::text = u.raw_user_meta_data->>'jubilant_test_invitation'
    and r.email = lower(trim(u.email))
    and r.expires_at > now()
  returning r.requested_by into actor;
  if actor is null then return new; end if;

  select lifespan_hours into strict lifespan from club_ops.test_settings where singleton;
  insert into club_ops.test_accounts(member, marked_by, expires_at)
  values (new.id, actor, now() + make_interval(hours => lifespan))
  on conflict (member) do nothing;
  return new;
end;
$$;

revoke all on function club_ops.classify_test_invitation() from public, anon, authenticated, service_role;
create trigger classify_test_invitation_after_profile_insert
after insert on public.profiles
for each row when (new.role = 'member')
execute function club_ops.classify_test_invitation();

commit;
