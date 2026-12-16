-- Retire duplicate legacy offices only if vacant. Keep the canonical Secretary and Social/ Welfare Director.
do $$ begin if exists(select from club_ops.officers where office in ('General Secretary','Welfare Officer')) then raise exception 'Reassign legacy officer before retiring role';end if;end $$;
delete from club_ops.role_catalog where name in ('General Secretary','Welfare Officer');
create or replace function public.club_role_add(p_name text)
returns void language plpgsql security definer set search_path = '' as $$
declare role_name text := btrim(coalesce(p_name, ''));
begin
  if not public.is_admin() or (auth.jwt()->>'aal') is distinct from 'aal2' then
    raise exception 'Verified administrator required';
  end if;
  if char_length(role_name) < 2 or char_length(role_name) > 48
     or role_name !~ '^[A-Za-z0-9][A-Za-z0-9 /&''.-]{1,47}$' then
    raise exception 'Use 2–48 letters, numbers, spaces, or / & . - punctuation';
  end if;
  if lower(role_name) in ('admin', 'member', 'members', 'member*', 'members*', 'ordinary member', 'financial secretary', 'general secretary', 'welfare officer', 'welfare') then
    raise exception 'That role name is reserved';
  end if;
  if exists (select from club_ops.role_catalog r where lower(r.name) = lower(role_name)) then
    raise exception 'That role already exists';
  end if;
  insert into club_ops.role_catalog(name, permission_key, sort_order, assignable)
  values (role_name, 'member',
    coalesce((select max(sort_order) + 1 from club_ops.role_catalog where assignable), 1000), true);
end $$;


create or replace function public.club_payment_list() returns jsonb language plpgsql stable security definer set search_path='' as $$
declare reviewer_access boolean:=coalesce(public.club_payment_can_review(),false); admin_access boolean:=coalesce(public.is_admin(),false); officer_access boolean:=coalesce(club_ops.permission_key() in ('finance','treasurer','auditor'),false);
begin
 if auth.uid() is null or public.finance_allowed() is not true then raise exception 'Active membership required';end if;
 return jsonb_build_object('verification_required',officer_access and not reviewer_access,'can_approve',reviewer_access and club_ops.permission_key()='finance','can_review',reviewer_access,'admin',admin_access,'pending_count',case when reviewer_access or admin_access or officer_access then (select count(*) from public.club_payment_submissions where status='Pending') else (select count(*) from public.club_payment_submissions where member=auth.uid() and status='Pending') end,'rows',coalesce((select jsonb_agg((to_jsonb(s)-'proof_path')||jsonb_build_object('member_name',coalesce(p.full_name,'Former member'),'proof_path',case when reviewer_access or s.member=auth.uid() then s.proof_path end) order by (s.status='Pending') desc,s.created_at desc) from (select * from public.club_payment_submissions where member=auth.uid() or reviewer_access order by (status='Pending') desc,created_at desc limit 200) s left join public.profiles p on p.id=s.member),'[]'::jsonb));
end $$;

