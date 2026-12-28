-- Directory-only role names, including unoccupied and non-assignable positions.
-- This intentionally uses the same eligibility gate as public.member_directory.
-- No role assignment, member identity or permission metadata is returned.
create function public.directory_club_positions()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
 select case when auth.uid() is not null and public.finance_allowed()
 then coalesce((select pg_catalog.jsonb_agg(r.name order by r.sort_order,r.name) from club_ops.role_catalog r), '[]'::jsonb)
 else '[]'::jsonb end
$$;
revoke all on function public.directory_club_positions() from public, anon, authenticated, service_role;
grant execute on function public.directory_club_positions() to authenticated;
comment on function public.directory_club_positions() is 'Read-only role names for eligible directory viewers, including vacant positions; no role administration privileges.';
