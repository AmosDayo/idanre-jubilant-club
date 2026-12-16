alter table club_ops.test_accounts add column if not exists expires_at timestamptz, add column if not exists paused_seconds bigint, add column if not exists last_error text;
create table if not exists club_ops.test_settings(singleton boolean primary key default true check(singleton), lifespan_hours integer not null default 168 check(lifespan_hours between 1 and 8760));
insert into club_ops.test_settings(singleton) values(true) on conflict do nothing;
alter table club_ops.test_settings enable row level security;
revoke all on club_ops.test_settings from public,anon,authenticated;
create or replace function public.club_test_mode(op text, target_id uuid default null, hours integer default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare u uuid:=auth.uid(); n integer; r jsonb;
begin
 if u is null or (auth.jwt()->>'aal') is distinct from 'aal2' or not public.is_admin() then raise exception 'Verified administrator required'; end if;
 perform from public.finance_control for update;
 if op in ('default','extend','schedule') and (hours is null or hours not between 1 and 8760) then raise exception 'Choose 1 to 8760 hours'; end if;
 if op='default' then update club_ops.test_settings set lifespan_hours=hours where singleton;
 elsif op in ('extend','schedule','pause','resume') then
 if target_id=u then raise exception 'Cannot manage own test expiry'; end if;
 if op='schedule' then update club_ops.test_accounts set expires_at=now()+make_interval(hours=>hours),paused_seconds=null,last_error=null where member=target_id and expires_at is null and paused_seconds is null;
 elsif op='extend' then update club_ops.test_accounts set expires_at=case when paused_seconds is null then greatest(now(),coalesce(expires_at,now()))+make_interval(hours=>hours) else expires_at end,paused_seconds=case when paused_seconds is not null then paused_seconds+hours*3600::bigint end,last_error=null where member=target_id;
 elsif op='pause' then update club_ops.test_accounts set paused_seconds=greatest(0,extract(epoch from expires_at-now())::bigint),expires_at=null where member=target_id and expires_at is not null;
 else update club_ops.test_accounts set expires_at=now()+make_interval(secs=>paused_seconds::double precision),paused_seconds=null,last_error=null where member=target_id and paused_seconds is not null; end if;
 get diagnostics n=row_count; if n<>1 then raise exception 'No eligible test account'; end if;
 insert into public.admin_audit_log(actor_id,actor_name,action,entity_type,entity_id,entity_label,changed_fields) select u,coalesce(a.full_name,'Administrator'),'UPDATE','member',target_id,coalesce(p.full_name,target_id::text),array['test_mode',op] from public.profiles a cross join public.profiles p where a.id=u and p.id=target_id;
 elsif op<>'list' then raise exception 'Invalid operation'; end if;
 select jsonb_build_object('default_hours',(select lifespan_hours from club_ops.test_settings where singleton),'accounts',coalesce(jsonb_agg(jsonb_build_object('id',t.member,'name',p.full_name,'role',p.role,'expires_at',t.expires_at,'paused_seconds',t.paused_seconds,'last_error',t.last_error,'marked_at',t.marked_at) order by t.expires_at nulls last),'[]'::jsonb)) into r from club_ops.test_accounts t join public.profiles p on p.id=t.member;
 return r;
end $$;
revoke all on function public.club_test_mode(text,uuid,integer) from public,anon;
grant execute on function public.club_test_mode(text,uuid,integer) to authenticated;
