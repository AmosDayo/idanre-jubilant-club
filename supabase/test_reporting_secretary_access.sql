CREATE OR REPLACE FUNCTION public.finance_read_test()
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
 if auth.uid() is null or not (coalesce(public.is_admin(),false) or (coalesce(public.finance_allowed(),false) and exists(select 1 from public.finance_control c where c.secretary=auth.uid()))) or (auth.jwt()->>'aal') is distinct from 'aal2' then raise exception 'Verified administrator or Financial Secretary required'; end if;
 return (select jsonb_build_object('admin',public.is_admin(),'secretary',c.secretary,'closed',c.closed,'me',auth.uid(),'verified',true,'mode','test',
 'people',coalesce((select jsonb_agg(jsonb_build_object('id',p.id,'name',coalesce(p.full_name,'Test member')||' · '||coalesce(p.membership_number,left(p.id::text,8))) order by p.full_name) from public.profiles p join club_ops.test_accounts t on t.member=p.id),'[]'::jsonb),
 'events',coalesce((select jsonb_agg(to_jsonb(e)-'actor'-'request_id'-'line' order by e.seq desc) from public.finance_events e where not exists(select 1 from club_ops.official_finance_events o where o.seq=e.seq)),'[]'::jsonb)) from public.finance_control c);
end $function$
;
revoke all on function public.finance_read_test() from public,anon;
grant execute on function public.finance_read_test() to authenticated;