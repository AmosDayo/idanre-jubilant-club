-- Allow any active member selected by the verified administrator to become
-- Financial Secretary. The finance_control trigger releases the previous office.
-- CREATE OR REPLACE preserves the existing function grants and attributes.
create or replace function public.finance_post(items jsonb, token uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare
  j jsonb;
  x club_ops.cases;
  a public.contributions;
  cleaned jsonb := '[]';
  bill date;
  actor uuid := auth.uid();
begin
  perform from public.finance_control for update;
  if not public.finance_allowed() or (auth.jwt()->>'aal') is distinct from 'aal2' then
    raise exception 'Verification required';
  end if;
  if jsonb_array_length(items) not between 1 and 500 then
    raise exception 'Expected 1–500 rows';
  end if;
  if exists(select from public.finance_events where request_id = token) then
    raise exception 'Request already posted';
  end if;

  for j in select * from jsonb_array_elements(items) loop
    if j->>'kind' = 'Legacy' then
      if club_ops.office() <> 'Financial Secretary' or jsonb_array_length(items) <> 1 then
        raise exception 'Secretary only';
      end if;
      select * into strict a from public.contributions
        where id = (j->>'source')::uuid and status = 'Paid';
      insert into club_ops.legacy values (a.id, token);
      bill := date_trunc('month', coalesce(a.date, a.created_at::date))::date;
      j := jsonb_build_object(
        'day', coalesce(a.date, a.created_at::date),
        'member', a.user_id,
        'amount', a.amount,
        'period', bill,
        'note', 'Reviewed archive payment'
      );
      if items->0->>'class' = 'Income' then
        j := j || '{"kind":"Income"}'::jsonb;
      else
        if exists(select from public.finance_events
          where member = a.user_id and period = bill and kind in ('Dues','Levy','Payment')) then
          raise exception 'Existing activity this month. Reconcile manually before importing.';
        end if;
        cleaned := cleaned || jsonb_build_array(j || jsonb_build_object(
          'kind', case when items->0->>'class' = 'Levy' then 'Levy' else 'Dues' end
        ));
        j := j || '{"kind":"Payment"}'::jsonb;
      end if;
    end if;

    if j->>'kind' = 'Expense' then
      select * into x from club_ops.cases
        where kind = 'Expense' and id = (j->>'approval')::uuid
          and stage = 'Approved' and author = actor for update;
      if not found or x.first_review = actor or x.final_review = actor then
        raise exception 'Submit expenses in Club office for review before posting';
      end if;
      j := jsonb_build_object('kind','Expense','amount',x.amount,'day',x.day,'note',x.detail);
      update club_ops.cases set stage = 'Posted' where id = x.id;
    end if;

    if j->>'kind' = 'Dues' and (
      exists(select from public.finance_events e
        where member = (j->>'member')::uuid
          and period = date_trunc('month',(j->>'period')::date)::date
          and kind = 'Dues'
          and not exists(select from public.finance_events r where r.kind = 'Reverse' and r.target = e.seq))
      or exists(select from jsonb_array_elements(cleaned) z
        where z->>'kind' = 'Dues' and z->>'member' = j->>'member'
          and left(z->>'period',7) = left(j->>'period',7))
    ) then
      raise exception 'Dues already charged for that member and month';
    end if;
    cleaned := cleaned || jsonb_build_array(j);
  end loop;

  if jsonb_array_length(items) > 1 or items->0->>'imported' = 'true' then
    insert into club_ops.imports
      values((select md5(string_agg(v::text, '|' order by v::text))
        from jsonb_array_elements(items) v), actor)
      on conflict do nothing;
    if not found then raise exception 'This batch has already been posted'; end if;
  end if;

  -- The wrapped finance_post enforces admin-only assignment. Its update fires
  -- release_office_for_financial_secretary, atomically clearing any prior office.
  perform club_ops.finance_post(cleaned, token);
  if items->0->>'kind' = 'Assign' then delete from club_ops.billing; end if;
end $$;
