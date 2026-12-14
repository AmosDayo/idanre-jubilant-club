-- Apply once after schema.sql. No existing member payments are copied.
create table public.finance_events (
 seq bigint generated always as identity primary key,
 created_at timestamptz not null default clock_timestamp(),
 actor uuid not null, author text not null, kind text not null,
 member uuid, person text, note text not null, amount numeric(15,2) not null,
 day date not null, period date, rate numeric, maturity date, target bigint references public.finance_events(seq),
 request_id uuid not null, line int not null, unique(request_id,line)
);
create unique index finance_reversed_once on public.finance_events(target) where kind='Reverse';
create table public.finance_control (
 singleton boolean primary key default true check(singleton),
 secretary uuid, closed date, revision bigint not null default 0
);
insert into public.finance_control default values;
alter table public.finance_events enable row level security;
alter table public.finance_control enable row level security;
revoke all on public.finance_events,public.finance_control from public,anon,authenticated;
create function public.finance_allowed() returns boolean language sql stable security definer set search_path='' as $$
 select exists(select from public.profiles where id=auth.uid() and
 ((role='member' and membership_status in ('Active','Dues Paid')) or public.is_admin()))
$$;
grant select on public.finance_control to authenticated;
create policy finance_signal on public.finance_control for select to authenticated using(public.finance_allowed());
alter publication supabase_realtime add table public.finance_control;

create function public.finance_read() returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
 if not public.finance_allowed() then raise exception 'Active membership or verified admin required'; end if;
 return (select jsonb_build_object(
 'admin',public.is_admin(),'secretary',c.secretary,'closed',c.closed,'me',auth.uid(),
 'verified',coalesce(auth.jwt()->>'aal'='aal2',false),
 'people',coalesce((select jsonb_agg(jsonb_build_object('id',id,'name',full_name||' · '||coalesce(membership_number,left(id::text,8))) order by full_name)
 from public.profiles where (public.is_admin() or c.secretary=auth.uid()) and membership_status in ('Active','Dues Paid') and role='member'),'[]'),
 'events',coalesce((select jsonb_agg(to_jsonb(e)-'actor'-'request_id'-'line' order by seq desc) from public.finance_events e),'[]'))
 from public.finance_control c);
end $$;

create function public.finance_post(items jsonb, token uuid) returns void language plpgsql security definer set search_path='' as $$
declare
 c public.finance_control%rowtype; old public.finance_events%rowtype;
 j jsonb; k text; m uuid; who text; label text; d date; p date; a numeric; r numeric; mat date;
 t bigint; n int:=0; author_name text; today date:=(now() at time zone 'Africa/Lagos')::date;
begin
 select * into strict c from public.finance_control for update;
 if not public.finance_allowed() or (auth.jwt()->>'aal') is distinct from 'aal2' then raise exception 'Verify your account first'; end if;
 if jsonb_typeof(items) is distinct from 'array' or jsonb_array_length(items) not between 1 and 500 then raise exception 'Submit 1–500 entries'; end if;
 select full_name into author_name from public.profiles where id=auth.uid();
 for j in select * from jsonb_array_elements(items) loop
 n:=n+1;
 k:=j->>'kind'; label:=trim(j->>'note'); m:=nullif(j->>'member','')::uuid;
 d:=(j->>'day')::date; p:=nullif(j->>'period','')::date; a:=coalesce(nullif(j->>'amount','')::numeric,0);
 t:=nullif(j->>'target','')::bigint; r:=nullif(j->>'rate','')::numeric; mat:=nullif(j->>'maturity','')::date;
 if (p is not null and (not isfinite(p) or p < date '1900-01-01' or p > date '9999-12-31')) or d < date '1900-01-01' or k is null or k not in ('Assign','Close','Reconcile','Opening','Dues','Levy','Payment','Income','Expense','Investment','Redemption','Interest','Reverse')
 or coalesce(length(label),0) not between 2 and 180 or d is null or not isfinite(d) or d>today or a<>round(a,2) or a not between 0 and 9999999999.99 then raise exception 'Invalid entry at row %',n; end if;
 if k='Assign' then
   if not public.is_admin() or jsonb_array_length(items)<>1 then raise exception 'Verified admin required'; end if;
   d:=today; a:=0; update public.finance_control set secretary=m where singleton is true;
 elsif c.secretary is distinct from auth.uid() or public.is_admin() then raise exception 'Secretary required';
 elsif k='Close' then
   if d<=c.closed or jsonb_array_length(items)<>1 then raise exception 'Choose a later closing date'; end if;
   a:=0; update public.finance_control set closed=d where singleton is true;
 elsif k='Reverse' then
   select * into strict old from public.finance_events where seq=t;
   if old.kind in ('Assign','Close','Reverse') or old.day<=c.closed then raise exception 'Cannot reverse this entry'; end if;
   d:=old.day; a:=0;
 elsif d<=c.closed or (a=0 and k<>'Reconcile') then raise exception 'Period closed or amount missing';
 end if;
 if k not in ('Assign','Dues','Levy','Payment') then m:=null; end if;
 who:=null;
 if m is not null then
   select full_name||' · '||coalesce(membership_number,left(id::text,8)) into strict who from public.profiles where id=m and membership_status in ('Active','Dues Paid') and role='member';
 end if;
 if k in ('Dues','Levy','Payment') then
   if m is null or p is null or not isfinite(p) then raise exception 'Select member and billing month'; end if;
   p:=date_trunc('month',p)::date;
 else p:=null; end if;
 if k='Investment' then
   if r is null or r not between 0 and 1000 or mat is null or not isfinite(mat) or mat>date '9999-12-31' or mat<=d then raise exception 'Check annual rate and maturity'; end if;
 else r:=null; mat:=null; end if;
 if k in ('Redemption','Interest') then
   if not exists(select from public.finance_events where seq=t and kind='Investment' and day<=d) then raise exception 'Select an earlier investment'; end if;
 elsif k<>'Reverse' then t:=null; end if;
 insert into public.finance_events(actor,author,kind,member,person,note,amount,day,period,rate,maturity,target,request_id,line)
 values(auth.uid(),author_name,k,m,who,label,a,d,p,r,mat,t,token,n);
 end loop;
 if exists(with live as (select * from public.finance_events e where not exists(select from public.finance_events x where x.kind='Reverse' and x.target=e.seq))
 select 1 from live where kind in ('Dues','Levy','Payment') group by member,period having sum(case when kind='Payment' then -amount else amount end)<0
 union all select 1 from live l left join live i on i.seq=l.target where l.kind in ('Redemption','Interest') group by l.target,i.amount having i.amount is null or sum(case when l.kind='Redemption' then l.amount else 0 end)>i.amount
 union all select 1 from live where kind='Opening' having count(*)>1)
 then raise exception 'Check for overpayment, duplicate opening balance or invalid investment balance'; end if;
 update public.finance_control set revision=revision+1 where singleton is true;
end $$;
revoke execute on function public.finance_read(), public.finance_post(jsonb,uuid), public.finance_allowed() from public,anon;
grant execute on function public.finance_read(), public.finance_post(jsonb,uuid), public.finance_allowed() to authenticated;
