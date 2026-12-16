-- Optional self-service payment notices. The existing manual posting route is unchanged.
begin;
create table public.club_payment_submissions(
 id uuid primary key default gen_random_uuid(), member uuid not null references public.profiles(id),
 amount numeric(12,2) not null check(amount>0 and amount<=9999999999.99),
 paid_on date not null, reference text not null check(length(reference) between 3 and 100),
 allocations jsonb not null, proof_path text, status text not null default 'Pending' check(status in ('Pending','Approved','Rejected','Already recorded')),
 created_at timestamptz not null default now(), reviewed_at timestamptz, reviewer uuid references public.profiles(id), decision text,
 ledger_token uuid unique, unique(member,reference)
);
alter table public.club_payment_submissions enable row level security;
revoke all on public.club_payment_submissions from public,anon,authenticated;
-- Access is through scoped functions only; no direct modification.
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types) values('payment-proofs','payment-proofs',false,5242880,array['application/pdf','image/jpeg','image/png']) on conflict(id) do nothing;
create function public.club_payment_can_review() returns boolean language sql stable security definer set search_path='' as $$
 select auth.uid() is not null and public.finance_allowed() and (auth.jwt()->>'aal')='aal2' and club_ops.permission_key() in ('finance','treasurer','auditor')
$$;
revoke all on function public.club_payment_can_review() from public,anon;
grant execute on function public.club_payment_can_review() to authenticated;
create policy payment_proof_upload on storage.objects for insert to authenticated with check(bucket_id='payment-proofs' and (storage.foldername(name))[1]=auth.uid()::text and exists(select 1 from public.profiles p where p.id=auth.uid() and p.role='member' and p.membership_status in ('Active','Dues Paid')));
create policy payment_proof_read on storage.objects for select to authenticated using(bucket_id='payment-proofs' and public.finance_allowed() and ((storage.foldername(name))[1]=auth.uid()::text or public.club_payment_can_review()));
create function public.club_payment_list() returns jsonb language plpgsql stable security definer set search_path='' as $$
declare reviewer_access boolean:=coalesce(public.club_payment_can_review(),false); admin_access boolean:=coalesce(public.is_admin(),false);
begin
 if auth.uid() is null or public.finance_allowed() is not true then raise exception 'Active membership required';end if;
 return jsonb_build_object('can_approve',reviewer_access and club_ops.permission_key()='finance','can_review',reviewer_access,'admin',admin_access,'pending_count',case when reviewer_access or admin_access then (select count(*) from public.club_payment_submissions where status='Pending') else (select count(*) from public.club_payment_submissions where member=auth.uid() and status='Pending') end,'rows',coalesce((select jsonb_agg((to_jsonb(s)-'proof_path')||jsonb_build_object('member_name',p.full_name,'proof_path',case when reviewer_access or s.member=auth.uid() then s.proof_path end) order by s.created_at desc) from (select * from public.club_payment_submissions where member=auth.uid() or reviewer_access order by created_at desc limit 200) s join public.profiles p on p.id=s.member),'[]'::jsonb));
end $$;
create function public.club_payment_submit(p_id uuid,p_amount numeric,p_day date,p_reference text,p_allocations jsonb,p_proof text default null) returns uuid language plpgsql security definer set search_path='' as $$
declare actor uuid:=auth.uid(); ref text:=lower(trim(p_reference)); a jsonb; total numeric:=0; m date; n numeric;
begin
 if actor is null or not exists(select 1 from public.profiles where id=actor and role='member' and membership_status in ('Active','Dues Paid')) then raise exception 'Active membership required';end if;
 if p_id is null or p_amount is null or p_amount<=0 or p_amount>9999999999.99 or p_amount<>round(p_amount,2) or p_day is null or not isfinite(p_day) or p_day<date '1900-01-01' or p_day>(now() at time zone 'Africa/Lagos')::date or coalesce(length(ref),0) not between 3 and 100 or jsonb_typeof(p_allocations) is distinct from 'array' or jsonb_array_length(p_allocations) not between 1 and 24 then raise exception 'Check payment details';end if;
 if p_proof is not null and (p_proof not like actor::text||'/'||p_id::text||'.%' or not exists(select 1 from storage.objects where bucket_id='payment-proofs' and name=p_proof)) then raise exception 'Proof unavailable';end if;
 for a in select * from jsonb_array_elements(p_allocations) loop
  m:=(a->>'period')::date;n:=(a->>'amount')::numeric;
  if m is null or not isfinite(m) or m<>date_trunc('month',m)::date or m<date '1900-01-01' or m>date_trunc('month',now() at time zone 'Africa/Lagos')::date or n is null or n<=0 or n<>round(n,2) then raise exception 'Check billing allocations';end if;total:=total+n;
 end loop;
 if total<>p_amount or (select count(distinct x->>'period') from jsonb_array_elements(p_allocations) x)<>jsonb_array_length(p_allocations) then raise exception 'Allocations must equal payment and months must be unique';end if;
 insert into public.club_payment_submissions(id,member,amount,paid_on,reference,allocations,proof_path) values(p_id,actor,p_amount,p_day,ref,p_allocations,p_proof);
 insert into public.notifications(user_id,type,related_id,title,body,href) select c.secretary,'announcement',p_id,'Payment awaiting verification','A member has submitted a payment notice. Review it against the bank statement.','/dashboard/payments' from public.finance_control c join public.profiles p on p.id=c.secretary where c.singleton and p.membership_status in ('Active','Dues Paid') on conflict do nothing;
 return p_id;
end $$;
create function public.club_payment_decide(p_id uuid,p_action text,p_reason text,p_existing bigint default null) returns void language plpgsql security definer set search_path='' as $$
declare s public.club_payment_submissions%rowtype; a jsonb; entries jsonb:='[]'; token uuid:=gen_random_uuid(); actor uuid:=auth.uid(); reason text:=trim(p_reason); e public.finance_events%rowtype;
begin
 perform 1 from public.finance_control for update;
 if actor is null or public.club_payment_can_review() is not true or club_ops.permission_key()<>'finance' then raise exception 'Verified Financial Secretary required';end if;
 select * into strict s from public.club_payment_submissions where id=p_id for update;
 if s.status<>'Pending' then raise exception 'Submission already reviewed';end if;
 if s.member=actor then raise exception 'Own submission cannot be reviewed';end if;
 if p_action not in ('Approved','Rejected','Already recorded') or coalesce(length(reason),0) not between 3 and 300 then raise exception 'Enter verification reason';end if;
 if p_action='Approved' then
  if exists(select 1 from public.finance_events f where f.kind='Payment' and f.member=s.member and f.day=s.paid_on and not exists(select 1 from public.finance_events r where r.kind='Reverse' and r.target=f.seq)) then raise exception 'Existing payment on this date: reconcile before approving or link an existing entry';end if;
  for a in select * from jsonb_array_elements(s.allocations) loop entries:=entries||jsonb_build_array(jsonb_build_object('kind','Payment','member',s.member,'day',s.paid_on,'period',a->>'period','amount',a->>'amount','note','Verified payment submission '||s.id::text));end loop;
  perform public.finance_post(entries,token);
 elsif p_action='Already recorded' then
  select * into strict e from public.finance_events where seq=p_existing and kind='Payment' and member=s.member and day=s.paid_on and amount=s.amount and not exists(select 1 from public.finance_events r where r.kind='Reverse' and r.target=p_existing);
  if jsonb_array_length(s.allocations)<>1 or e.period is distinct from (s.allocations->0->>'period')::date then raise exception 'Existing payment does not match allocation';end if;
  token:=e.request_id;
 else token:=null;
 end if;
 update public.club_payment_submissions set status=p_action,reviewed_at=now(),reviewer=actor,decision=reason,ledger_token=token where id=p_id;
 insert into club_ops.history(actor,action,subject) values(actor,'Payment submission '||p_action,p_id::text);
 insert into public.notifications(user_id,type,related_id,title,body,href) values(s.member,'announcement',md5('payment-decision-'||p_id::text)::uuid,'Payment submission reviewed','Your payment submission is '||lower(p_action)||'. Open your payment submissions to see the decision.','/dashboard/payments') on conflict do nothing;
end $$;
revoke all on function public.club_payment_list(),public.club_payment_submit(uuid,numeric,date,text,jsonb,text),public.club_payment_decide(uuid,text,text,bigint) from public,anon;
grant execute on function public.club_payment_list(),public.club_payment_submit(uuid,numeric,date,text,jsonb,text),public.club_payment_decide(uuid,text,text,bigint) to authenticated;
commit;
