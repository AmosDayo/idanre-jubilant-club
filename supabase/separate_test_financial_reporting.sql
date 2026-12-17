create or replace function public.finance_read_test() returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
 if auth.uid() is null or not coalesce(public.is_admin(),false) or (auth.jwt()->>'aal') is distinct from 'aal2' then raise exception 'Verified administrator required'; end if;
 return (select jsonb_build_object('admin',true,'secretary',c.secretary,'closed',c.closed,'me',auth.uid(),'verified',true,'mode','test',
 'people',coalesce((select jsonb_agg(jsonb_build_object('id',p.id,'name',coalesce(p.full_name,'Test member')||' · '||coalesce(p.membership_number,left(p.id::text,8))) order by p.full_name) from public.profiles p join club_ops.test_accounts t on t.member=p.id),'[]'::jsonb),
 'events',coalesce((select jsonb_agg(to_jsonb(e)-'actor'-'request_id'-'line' order by e.seq desc) from public.finance_events e where not exists(select 1 from club_ops.official_finance_events o where o.seq=e.seq)),'[]'::jsonb)) from public.finance_control c);
end $$;
revoke all on function public.finance_read_test() from public,anon;
grant execute on function public.finance_read_test() to authenticated;
create or replace function public.finance_read_personal() returns jsonb language plpgsql stable security definer set search_path='' as $$
declare u uuid:=auth.uid();
begin
 if u is null or not coalesce(public.finance_allowed(),false) then raise exception 'Active membership required'; end if;
 return (select jsonb_build_object('admin',public.is_admin(),'secretary',c.secretary,'closed',c.closed,'me',u,'verified',coalesce(auth.jwt()->>'aal'='aal2',false),'mode','personal','people','[]'::jsonb,
 'events',coalesce((select jsonb_agg(to_jsonb(e)-'actor'-'request_id'-'line' order by e.seq desc) from public.finance_events e where (e.member=u or (e.kind='Reverse' and exists(select 1 from public.finance_events p where p.seq=e.target and p.member=u))) and (exists(select 1 from club_ops.test_accounts t where t.member=u) or exists(select 1 from club_ops.official_finance_events o where o.seq=e.seq))),'[]'::jsonb)) from public.finance_control c);
end $$;
revoke all on function public.finance_read_personal() from public,anon;
grant execute on function public.finance_read_personal() to authenticated;