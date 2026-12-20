begin;

create function public.club_reschedule_test_expiry(target_id uuid, duration_minutes integer)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  actor uuid := auth.uid();
  account club_ops.test_accounts%rowtype;
begin
  if actor is null or (auth.jwt()->>'aal') is distinct from 'aal2' or not public.is_admin() then
    raise exception 'Verified administrator required' using errcode = '42501';
  end if;
  if target_id is null or target_id = actor then
    raise exception 'Choose another Test account' using errcode = '22023';
  end if;
  if duration_minutes is null or duration_minutes not between 1 and 525600 then
    raise exception 'Choose a lifespan between one minute and 365 days' using errcode = '22023';
  end if;

  update club_ops.test_accounts as t
  set expires_at = case when t.paused_seconds is null
        then clock_timestamp() + make_interval(mins => duration_minutes)
        else null end,
      paused_seconds = case when t.paused_seconds is not null
        then duration_minutes::bigint * 60
        else null end,
      warned_expiry = null
  where t.member = target_id
  returning t.* into account;

  if not found then
    raise exception 'No eligible Test account. Refresh Membership Management and try again.' using errcode = '22023';
  end if;

  insert into public.admin_audit_log(
    actor_id, actor_name, action, entity_type, entity_id, entity_label, changed_fields
  )
  select actor, coalesce(a.full_name, 'Administrator'), 'UPDATE', 'member',
    target_id, coalesce(p.full_name, target_id::text),
    array['test_mode', 'reschedule', 'duration_minutes']
  from public.profiles as a
  cross join public.profiles as p
  where a.id = actor and p.id = target_id;

  return jsonb_build_object(
    'id', account.member,
    'expires_at', account.expires_at,
    'paused_seconds', account.paused_seconds,
    'last_error', account.last_error
  );
end;
$$;

revoke all on function public.club_reschedule_test_expiry(uuid, integer) from public, anon;
grant execute on function public.club_reschedule_test_expiry(uuid, integer) to authenticated;

commit;
