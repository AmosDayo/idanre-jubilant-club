begin;

create function club_ops.billing_operator() returns boolean
language sql stable set search_path = '' as $$
  select auth.uid() is not null
    and coalesce(auth.jwt()->>'aal' = 'aal2', false)
    and coalesce(public.finance_allowed(), false)
    and (coalesce(public.is_admin(), false)
      or exists(select 1 from public.finance_control where secretary = auth.uid()))
$$;

-- These flags are shared by the billing register and the locked correction.
create function club_ops.billing_payment_pending(p_member uuid, p_period date, p_seq bigint)
returns boolean language sql stable set search_path = '' as $$
  select exists (
    select 1 from public.club_payment_submissions s
    cross join lateral jsonb_array_elements(s.allocations) a
    where s.member = p_member and s.status = 'Pending' and a->>'period' = p_period::text
      and (a->>'obligation_seq' is null or a->>'obligation_seq' = p_seq::text)
  ) or exists (
    select 1 from public.club_gateway_payments g
    where g.member = p_member and g.obligation_seq = p_seq
      and g.state in ('initializing', 'initialized', 'verified', 'review_required')
  )
$$;

create function club_ops.billing_payment_recorded(p_member uuid, p_period date, p_seq bigint)
returns boolean language sql stable set search_path = '' as $$
  select exists (
    select 1 from public.finance_events e
    left join club_ops.payment_allocations a on a.payment_seq = e.seq
    where e.kind = 'Payment' and e.member = p_member and e.period = p_period
      and (a.obligation_seq is null or a.obligation_seq = p_seq)
      and not exists (select 1 from public.finance_events r where r.kind = 'Reverse' and r.target = e.seq)
  )
$$;

create function public.club_billing_read(p_period date) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not club_ops.billing_operator() then raise exception 'Verified finance officer required'; end if;
  if p_period is null or not isfinite(p_period) or p_period < date '1900-01-01'
    or p_period > date '9999-12-01' or p_period <> date_trunc('month', p_period)::date then
    raise exception 'Choose a billing month';
  end if;

  return (
    with charges as (
      select e.seq, e.member, e.person as name, e.kind, e.note, e.day, e.amount,
        b.paid, b.legacy_unallocated, b.month_remaining,
        count(*) over (partition by e.member) as member_charges,
        club_ops.billing_payment_pending(e.member, e.period, e.seq) as pending,
        club_ops.billing_payment_recorded(e.member, e.period, e.seq) as payment_recorded,
        coalesce(e.day <= c.closed or (e.period + interval '1 month - 1 day')::date <= c.closed, false) as closed,
        coalesce(p.membership_status in ('Active', 'Dues Paid'), false) as active
      from club_ops.official_finance_events e
      join club_ops.obligation_balances b on b.seq = e.seq
      cross join public.finance_control c
      left join public.profiles p on p.id = e.member
      where e.period = p_period and e.kind in ('Dues', 'Levy')
    ), totals as (
      select member, sum(amount) as billed, max(month_remaining) as remaining
      from charges group by member
    )
    select jsonb_build_object(
      'charges', coalesce((select jsonb_agg(to_jsonb(ch) order by ch.name, ch.seq desc) from charges ch), '[]'::jsonb),
      'members', coalesce((
        select jsonb_agg(jsonb_build_object(
          'id', p.id, 'name', p.full_name || ' · ' || coalesce(p.membership_number, left(p.id::text, 8)),
          'in_batch', p.role = 'member' and p.join_date <= p_period
        ) order by p.full_name, p.id)
        from public.profiles p
        where p.membership_status in ('Active', 'Dues Paid')
          and not exists (select 1 from club_ops.test_accounts t where t.member = p.id)
      ), '[]'::jsonb),
      'closed', (select closed from public.finance_control),
      'billed', coalesce(sum(billed), 0),
      'collected', coalesce(sum(billed - remaining), 0),
      'outstanding', coalesce(sum(greatest(remaining, 0)), 0)
    ) from totals
  );
end $$;

create function public.club_billing_assign(
  p_period date, p_day date, p_kind text, p_amount numeric, p_note text,
  p_members uuid[], p_all boolean, p_token uuid
) returns void language plpgsql security definer set search_path = '' as $$
declare
  items jsonb;
begin
  perform 1 from public.finance_control for update;
  if not club_ops.billing_operator() then raise exception 'Verified finance officer required'; end if;
  if p_token is null or coalesce(cardinality(p_members), 0) not between 1 and 500
    or p_all is null or p_kind is null or p_kind not in ('Dues', 'Levy')
    or p_period is null or not isfinite(p_period) or p_period < date '1900-01-01'
    or p_period > date '9999-12-01' or p_period <> date_trunc('month', p_period)::date then
    raise exception 'Check the charge type, billing month and recipients (1–500)';
  end if;

  if (p_period + interval '1 month - 1 day')::date <= (select closed from public.finance_control) then
    raise exception 'This billing month is closed';
  end if;

  select jsonb_agg(jsonb_build_object(
    'kind', p_kind, 'member', p.id, 'period', p_period,
    'day', p_day, 'amount', p_amount, 'note', trim(p_note)
  ) order by p.id) into items
  from public.profiles p
  where p.id = any(p_members) and p.membership_status in ('Active', 'Dues Paid')
    and (not p_all or (p.role = 'member' and p.join_date <= p_period))
    and not exists (select 1 from club_ops.test_accounts t where t.member = p.id);

  if coalesce(jsonb_array_length(items), 0) <> cardinality(p_members) then
    raise exception 'The eligible member list changed. Refresh and review the recipients again';
  end if;
  if (select count(*) from public.finance_events e where e.request_id = p_token
    and e.actor = auth.uid() and e.kind = p_kind and e.member = any(p_members)
    and e.day = p_day and e.period = p_period and e.amount = p_amount and e.note = trim(p_note))
    = cardinality(p_members) then return; end if;

  perform public.finance_post(items, p_token);
end $$;

create function public.club_billing_correct(
  p_seq bigint, p_amount numeric, p_note text, p_reason text, p_token uuid
) returns void language plpgsql security definer set search_path = '' as $$
declare
  original public.finance_events%rowtype;
  closed_through date;
begin
  select closed into strict closed_through from public.finance_control for update;
  if not club_ops.billing_operator() then raise exception 'Verified finance officer required'; end if;
  if p_token is null or p_amount is null or p_amount not between 0.01 and 9999999999.99
    or p_amount <> round(p_amount, 2) or coalesce(length(trim(p_note)), 0) not between 2 and 180
    or coalesce(length(trim(p_reason)), 0) not between 3 and 180 then
    raise exception 'Enter a valid amount, description and correction reason';
  end if;

  select e.* into original from club_ops.official_finance_events e
  where e.seq = p_seq and e.kind in ('Dues', 'Levy') and e.member is not null and e.period is not null;
  if not found then raise exception 'Charge unavailable'; end if;
  if exists (
    select 1 from public.finance_events r join public.finance_events n on n.request_id = r.request_id
    where r.request_id = p_token and r.actor = auth.uid() and r.kind = 'Reverse' and r.target = p_seq
      and r.note = trim(p_reason) and n.line = 2 and n.kind = original.kind
      and n.amount = p_amount and n.note = trim(p_note)
  ) then return; end if;

  if exists (select 1 from public.finance_events r where r.kind = 'Reverse' and r.target = p_seq) then
    raise exception 'This charge was already corrected or reversed. Refresh the list';
  end if;
  if original.day <= closed_through or (original.period + interval '1 month - 1 day')::date <= closed_through then
    raise exception 'This charge belongs to a closed accounting period';
  end if;
  if club_ops.billing_payment_pending(original.member, original.period, p_seq) then
    raise exception 'Review the pending payment before editing this charge';
  end if;
  if club_ops.billing_payment_recorded(original.member, original.period, p_seq) then
    raise exception 'Review the recorded payment before correcting this charge';
  end if;
  if original.amount = p_amount and original.note = trim(p_note) then
    raise exception 'Change the amount or description before saving';
  end if;
  if exists (select 1 from public.finance_events where request_id = p_token) then
    raise exception 'Request already posted';
  end if;

  -- The public posting wrapper checks for duplicate dues before it processes
  -- any reversal. The existing ledger writer can post this pair together.
  -- The replacement retains the original member, kind, date and billing month.
  perform club_ops.finance_post(jsonb_build_array(
    jsonb_build_object('kind', 'Reverse', 'target', p_seq, 'day', original.day, 'note', trim(p_reason)),
    jsonb_build_object('kind', original.kind, 'member', original.member, 'day', original.day,
      'period', original.period, 'amount', p_amount, 'note', trim(p_note))
  ), p_token);
end $$;

-- Older payment submissions can apply to a month without a charge ID. Take
-- the same lock as the correction before those submissions become pending.
create function club_ops.billing_lock_payment_submission() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform 1 from public.finance_control for update;
  return new;
end $$;
create trigger billing_lock_payment_submission before insert on public.club_payment_submissions
for each row execute function club_ops.billing_lock_payment_submission();

-- Checkout reads the charge before reserving it. Recheck under the ledger
-- lock so a reservation cannot start for a charge that was just corrected.
create function club_ops.billing_validate_checkout() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform 1 from public.finance_control for update;
  if not exists (
    select 1 from club_ops.obligation_balances b
    where b.seq = new.obligation_seq and b.member = new.member and b.period = new.period
      and greatest(0, least(b.amount - b.paid - b.legacy_unallocated, b.month_remaining)) * 100 = new.amount_kobo
  ) then
    raise exception 'The outstanding charge changed. Refresh before paying' using errcode = 'PBC01';
  end if;
  return new;
end $$;
create trigger billing_validate_checkout before insert on public.club_gateway_payments
for each row execute function club_ops.billing_validate_checkout();

revoke all on function club_ops.billing_operator(),
  club_ops.billing_payment_pending(uuid, date, bigint), club_ops.billing_payment_recorded(uuid, date, bigint),
  club_ops.billing_lock_payment_submission(), club_ops.billing_validate_checkout()
  from public, anon, authenticated;
revoke all on function public.club_billing_read(date),
  public.club_billing_assign(date, date, text, numeric, text, uuid[], boolean, uuid),
  public.club_billing_correct(bigint, numeric, text, text, uuid) from public, anon;
grant execute on function public.club_billing_read(date),
  public.club_billing_assign(date, date, text, numeric, text, uuid[], boolean, uuid),
  public.club_billing_correct(bigint, numeric, text, text, uuid) to authenticated;

commit;
