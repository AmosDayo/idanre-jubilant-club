CREATE OR REPLACE FUNCTION public.finance_read()
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
 if auth.uid() is null or not coalesce(public.finance_allowed(),false) then raise exception 'Active membership or verified admin required'; end if;
 return (select jsonb_build_object('mode','official','has_test_records',case when public.is_admin() and (auth.jwt()->>'aal')='aal2' then exists(select 1 from public.finance_events e where e.kind not in ('Assign','Close') and not exists(select 1 from club_ops.official_finance_events o where o.seq=e.seq)) else false end,'admin',public.is_admin(),'secretary',c.secretary,'closed',c.closed,'me',auth.uid(),
 'verified',coalesce(auth.jwt()->>'aal'='aal2',false),
 'people',coalesce((select jsonb_agg(jsonb_build_object('id',p.id,'name',p.full_name||' · '||coalesce(p.membership_number,left(p.id::text,8)),'status',p.membership_status) order by p.full_name,p.id)
 from public.profiles p where (p.role='member' or public.is_admin() or c.secretary=auth.uid()) and p.membership_status in ('Active','Dues Paid') and not exists(select 1 from club_ops.test_accounts t where t.member=p.id)),'[]'::jsonb),
 'events',coalesce((select jsonb_agg(to_jsonb(e)-'actor'-'request_id'-'line' order by seq desc) from club_ops.official_finance_events e),'[]'::jsonb))
 from public.finance_control c);
end $function$
;
revoke all on function public.finance_read() from public,anon;
grant execute on function public.finance_read() to authenticated;