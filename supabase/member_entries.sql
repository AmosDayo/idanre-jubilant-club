-- Admin intake. Only the secretary posts to the existing ledger.
create table club_ops.member_entries(
 id uuid primary key default gen_random_uuid(), author uuid not null, member uuid not null references public.profiles(id),
 kind text not null check(kind in ('Dues','Levy','Giving')), mode text not null check(mode in ('Charge','Payment','Both','Gift')),
 amount numeric not null check(amount between 0.01 and 9999999999.99 and amount=round(amount,2)),
 day date not null, period date, note text not null check(length(note) between 2 and 130),
 reference text not null check(length(reference) between 2 and 40), created timestamptz default now(),
 stage text not null default 'Pending', reviewer uuid, reviewed timestamptz);
create unique index intake_reference on club_ops.member_entries(member,lower(reference)) where stage <> 'Declined';
revoke all on club_ops.member_entries from public,anon,authenticated;
create function public.member_intake(op text, payload jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare u uuid:=auth.uid(); m uuid:=(payload->>'member')::uuid; x club_ops.member_entries; j jsonb; items jsonb:='[]'; 
 elevated boolean:=coalesce(auth.jwt()->>'aal'='aal2',false); admin_ok boolean:=coalesce(public.is_admin(),false) and elevated;
 sec boolean:=club_ops.office()='Financial Secretary' and elevated;
begin
 if u is null or public.finance_allowed() is not true then raise exception 'Active membership required'; end if;
 if op='list' then
 return coalesce((select jsonb_agg(jsonb_build_object('id',a.id,'name',p.full_name,'kind',a.kind,'mode',a.mode,'amount',a.amount,'day',a.day,'period',a.period,'note',a.note,
 'reference',case when admin_ok or sec then a.reference end,
 'stage',case when exists(select from public.finance_events e join public.finance_events r on r.target=e.seq and r.kind='Reverse' where e.request_id=a.id) then 'Reversal recorded' else a.stage end) order by a.created desc)
 from club_ops.member_entries a join public.profiles p on p.id=a.member where
 (m is null and sec and a.stage='Pending') or (a.member=m and (admin_ok or sec or a.stage='Posted'))),'[]'::jsonb);
 elsif op='submit' and admin_ok then
 if not exists(select from public.profiles where id=m and role='member' and membership_status in ('Active','Dues Paid')) then raise exception 'Select an active member'; end if;
 if (payload->>'day')::date not between date '1900-01-01' and (now() at time zone 'Africa/Lagos')::date or
 ((payload->>'kind'='Giving') is distinct from (payload->>'mode'='Gift')) or
 (payload->>'kind'<>'Giving' and coalesce(payload->>'period','') !~ '^[1-9][0-9]{3}-(0[1-9]|1[0-2])-01$') then raise exception 'Check date and billing period'; end if;
 insert into club_ops.member_entries(author,member,kind,mode,amount,day,period,note,reference)
 values(u,m,payload->>'kind',payload->>'mode',(payload->>'amount')::numeric,(payload->>'day')::date,case when payload->>'kind'<>'Giving' then (payload->>'period')::date end,btrim(payload->>'note'),btrim(payload->>'reference'));
 elsif op in ('post','decline') and sec then
 perform from public.finance_control for update;
 select * into strict x from club_ops.member_entries where id=(payload->>'id')::uuid and stage='Pending' for update;
 if x.author=u then raise exception 'Separate reviewer required'; end if;
 if op='post' then
 j:=jsonb_build_object('member',x.member,'day',x.day,'period',x.period,'note',x.kind||' · '||x.note,'amount',x.amount);
 if x.mode in ('Charge','Both') then
 if exists(select from public.finance_events e where e.member=x.member and e.period=x.period and e.kind=x.kind and (x.kind='Dues' or e.amount=x.amount) and not exists(select from public.finance_events r where r.kind='Reverse' and r.target=e.seq)) then raise exception 'Existing charge. Decline and submit payment only if applicable.'; end if;
 items:=items||jsonb_build_array(j||jsonb_build_object('kind',x.kind));
 end if;
 if x.mode in ('Payment','Both','Gift') then
 items:=items||jsonb_build_array(j||jsonb_build_object('kind',case when x.mode='Gift' then 'Income' else 'Payment' end));
 end if;
 perform public.finance_post(items,x.id);
 end if;
 update club_ops.member_entries set stage=case when op='post' then 'Posted' else 'Declined' end,reviewer=u,reviewed=now() where id=x.id;
 else raise exception 'Verified officer required'; end if;
 return 'true'::jsonb;
end $$;
revoke all on function public.member_intake(text,jsonb) from public,anon;
grant execute on function public.member_intake(text,jsonb) to authenticated;
