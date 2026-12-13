-- Only shared ledger identities. Historical archive preferences are unchanged.
create function public.club_roster() returns jsonb language sql stable security definer set search_path='' as $$
select coalesce(jsonb_agg(jsonb_build_object('id',id,'name',full_name||' · '||coalesce(membership_number,left(id::text,8)),'status',membership_status) order by full_name,id),'[]')
from public.profiles where public.finance_allowed() and role='member' and membership_status in ('Active','Dues Paid')
$$;
create table club_ops.finance_publication(singleton boolean primary key check(singleton), summary jsonb);
create function public.club_totals() returns jsonb language sql stable security definer set search_path='' as $$
 select summary from club_ops.finance_publication where singleton
$$;
create function public.publish_totals(show_totals boolean) returns void language plpgsql security definer set search_path='' as $$
begin
 if not public.finance_allowed() or not exists(select from public.finance_control where secretary=auth.uid() and auth.jwt()->>'aal'='aal2' for update) then raise exception 'Verified Financial Secretary required'; end if;
 delete from club_ops.finance_publication;
 if show_totals then
 insert into club_ops.finance_publication select true,jsonb_build_object('published',now(),
 'cash',sum(case when kind in ('Opening','Payment','Income','Redemption','Interest') then amount when kind in ('Expense','Investment') then -amount else 0 end),
 'invested',sum(case when kind='Investment' then amount when kind='Redemption' then -amount else 0 end),
 'outstanding',sum(case when kind in ('Dues','Levy') then amount when kind='Payment' then -amount else 0 end))
 from public.finance_events e where kind not in ('Close','Reverse','Assign') and not exists(select from public.finance_events r where r.kind='Reverse' and r.target=e.seq) having count(*)>0;
 if not found then raise exception 'Empty ledger'; end if;
 end if;
end $$;
create table club_ops.birthday_sharing(member uuid primary key references public.profiles(id) on delete cascade);
revoke all on club_ops.birthday_sharing,club_ops.finance_publication from public,anon,authenticated;
create function public.club_birthdays(opt_in boolean default null) returns jsonb language plpgsql security definer set search_path='' as $$
begin
 if not public.finance_allowed() then raise exception 'Membership required'; end if;
 if opt_in then
 if not exists(select from public.profiles where id=auth.uid() and date_of_birth is not null) then raise exception 'Add your birthday to your profile first';end if;
 insert into club_ops.birthday_sharing values(auth.uid()) on conflict do nothing;
 elsif opt_in=false then delete from club_ops.birthday_sharing where member=auth.uid(); end if;
 return (select coalesce(jsonb_agg(jsonb_build_object('name',full_name,'day',to_char(date_of_birth,'DD Mon'),'mine',id=auth.uid()) order by to_char(date_of_birth,'MMDD')),'[]') from public.profiles join club_ops.birthday_sharing on member=id where membership_status in ('Active','Dues Paid') and date_of_birth is not null);
end $$;
revoke execute on function public.club_roster(),public.publish_totals(boolean),public.club_birthdays(boolean),public.club_totals() from public,anon;
grant execute on function public.club_roster(),public.publish_totals(boolean),public.club_birthdays(boolean) to authenticated;
grant execute on function public.club_totals() to anon,authenticated;
create function public.portal_role() returns text language sql stable security definer set search_path='' as $$
 select club_ops.office() where public.finance_allowed()
$$;
create function public.portal_topics() returns jsonb language sql stable security definer set search_path='' as $$
 select coalesce(jsonb_agg(jsonb_build_object('label',label,'kind',kind)),'[]') from club_ops.cases where kind in ('Meeting','Project','Poll') and public.finance_allowed()
$$;
revoke execute on function public.portal_topics(),public.portal_role() from public,anon;
grant execute on function public.portal_topics(),public.portal_role() to authenticated;
