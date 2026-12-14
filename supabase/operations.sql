-- Apply once after finance.sql. No financial history is published automatically.
create schema club_ops;
revoke all on schema club_ops from public,anon,authenticated;
create table club_ops.officers (office text primary key, person uuid unique references public.profiles(id) on delete cascade);
create table club_ops.cases (
 id uuid primary key default gen_random_uuid(), kind text not null, author uuid not null, label text not null,
 detail text not null, amount numeric(15,2), day date not null, stage text not null default 'Open',
 first_review uuid, final_review uuid, response text, created timestamptz default now());
create table club_ops.ballots (issue uuid references club_ops.cases, voter uuid, choice boolean not null, primary key(issue,voter));
create table club_ops.history(id bigint generated always as identity, actor uuid, action text, subject text, at_time timestamptz default now());
create table club_ops.legacy(id uuid primary key, ref uuid unique not null);
create table club_ops.imports(digest text primary key, actor uuid);
create table club_ops.billing (id boolean primary key check(id), owner_id uuid not null, amount numeric(15,2), begins date);
create table club_ops.identity (id boolean primary key check(id), info jsonb not null);
create view public.club_identity as select info from club_ops.identity;
grant select on public.club_identity to anon,authenticated;
create function club_ops.office() returns text language sql stable set search_path='' as $$
 select case when public.is_admin() then 'Admin'
 when (select secretary from public.finance_control)=auth.uid() then 'Financial Secretary'
 else coalesce((select office from club_ops.officers where person=auth.uid()),'Member') end
$$;
create function public.club_overview() returns jsonb language plpgsql stable security definer set search_path='' as $$
declare role_name text:=club_ops.office(); elevated boolean:=coalesce(auth.jwt()->>'aal'='aal2',false);
begin
 if not public.finance_allowed() then raise exception 'Active membership required'; end if;
 return jsonb_build_object('role',role_name,'verified',elevated,'me',auth.uid(),
 'monthly',(select amount from club_ops.billing where owner_id=(select secretary from public.finance_control)),
 'officers',coalesce((select jsonb_object_agg(office,person) from club_ops.officers),'{}'),
 'cases',coalesce((select jsonb_agg(to_jsonb(c)||jsonb_build_object(
 'voted',exists(select from club_ops.ballots where issue=c.id and voter=auth.uid()),
 'yes',case when stage='Closed' then (select count(*) from club_ops.ballots where issue=c.id and choice) end,
 'no',case when stage='Closed' then (select count(*) from club_ops.ballots where issue=c.id and not choice) end) order by created desc)
 from club_ops.cases c where kind in ('Meeting','Project','Poll','Budget') or author=auth.uid() or
 (elevated and ((kind='Welfare' and role_name='Welfare Officer') or (kind='Dispute' and role_name='Financial Secretary')
 or (kind='Expense' and role_name in ('President','Treasurer','Auditor','Financial Secretary'))))),'[]'),
 'history',case when elevated and role_name in ('Admin','Auditor') then coalesce((select jsonb_agg(h) from (select * from club_ops.history order by id desc limit 100) h),'[]') else '[]'::jsonb end,
 'archive',case when elevated and role_name='Financial Secretary' then coalesce((select jsonb_agg(jsonb_build_object('id',a.id,'name',p.full_name,'title',a.title,'amount',a.amount,'date',coalesce(a.date,a.created_at::date))) from public.contributions a join public.profiles p on p.id=a.user_id where a.status='Paid' and not exists(select from club_ops.legacy l where l.id=a.id)),'[]') else '[]'::jsonb end);
end $$;

alter function public.finance_post(jsonb,uuid) set schema club_ops;
revoke execute on function club_ops.finance_post(jsonb,uuid) from authenticated,anon,public;
create function public.finance_post(items jsonb, token uuid) returns void language plpgsql security definer set search_path='' as $$
declare j jsonb; x club_ops.cases; a public.contributions; cleaned jsonb:='[]'; bill date; actor uuid:=auth.uid();
begin
 perform from public.finance_control for update;
 if not public.finance_allowed() or (auth.jwt()->>'aal') is distinct from 'aal2' then raise exception 'Verification required'; end if;
 if jsonb_array_length(items) not between 1 and 500 then raise exception 'Expected 1–500 rows'; end if;
 if exists(select from public.finance_events where request_id=token) then raise exception 'Request already posted'; end if;
 for j in select * from jsonb_array_elements(items) loop
 if j->>'kind'='Assign' and exists(select from club_ops.officers where person=nullif(j->>'member','')::uuid) then raise exception 'Remove the other office before appointing this secretary'; end if;
 if j->>'kind'='Legacy' then
 if club_ops.office()<>'Financial Secretary' or jsonb_array_length(items)<>1 then raise exception 'Secretary only'; end if;
 select * into strict a from public.contributions where id=(j->>'source')::uuid and status='Paid';
 insert into club_ops.legacy values(a.id,token);
 bill:=date_trunc('month',coalesce(a.date,a.created_at::date))::date;
 j:=jsonb_build_object('day',coalesce(a.date,a.created_at::date),'member',a.user_id,'amount',a.amount,'period',bill,'note','Reviewed archive payment');
 if items->0->>'class'='Income' then j:=j||'{"kind":"Income"}'::jsonb;
 else
 if exists(select from public.finance_events where member=a.user_id and period=bill and kind in ('Dues','Levy','Payment')) then raise exception 'Existing activity this month. Reconcile manually before importing.'; end if;
 cleaned:=cleaned||jsonb_build_array(j||jsonb_build_object('kind',case when items->0->>'class'='Levy' then 'Levy' else 'Dues' end));
 j:=j||'{"kind":"Payment"}'::jsonb;
 end if;
 end if;
 if j->>'kind'='Expense' then
 select * into x from club_ops.cases where kind='Expense' and id=(j->>'approval')::uuid and stage='Approved' and author=actor for update;
 if not found or x.first_review=actor or x.final_review=actor then raise exception 'Submit expenses in Club office for review before posting'; end if;
 j:=jsonb_build_object('kind','Expense','amount',x.amount,'day',x.day,'note',x.detail);
 update club_ops.cases set stage='Posted' where id=x.id;
 end if;
 if j->>'kind'='Dues' and (exists(select from public.finance_events e where member=(j->>'member')::uuid and period=date_trunc('month',(j->>'period')::date)::date and kind='Dues' and not exists(select from public.finance_events r where r.kind='Reverse' and r.target=e.seq)) or exists(select from jsonb_array_elements(cleaned) z where z->>'kind'='Dues' and z->>'member'=j->>'member' and left(z->>'period',7)=left(j->>'period',7))) then raise exception 'Dues already charged for that member and month'; end if;
 cleaned:=cleaned||jsonb_build_array(j);
 end loop;
 if jsonb_array_length(items)>1 or items->0->>'imported'='true' then
 insert into club_ops.imports values((select md5(string_agg(v::text,'|' order by v::text)) from jsonb_array_elements(items) v),actor) on conflict do nothing;
 if not found then raise exception 'This batch has already been posted'; end if;
 end if;
 perform club_ops.finance_post(cleaned,token);
 if items->0->>'kind'='Assign' then delete from club_ops.billing; end if;
end $$;

create function public.club_action(payload jsonb) returns void language plpgsql security definer set search_path='' as $$
declare
 actor uuid:=auth.uid(); role_name text; op text:=payload->>'action'; k text:=payload->>'kind';
 note text:=trim(payload->>'detail'); person uuid:=nullif(payload->>'person','')::uuid;
 subject uuid:=nullif(payload->>'id','')::uuid; x club_ops.cases; nm text; amt numeric:=nullif(payload->>'amount','')::numeric;
 today date:=(now() at time zone 'Africa/Lagos')::date; d date:=coalesce(nullif(payload->>'day','')::date,today);
begin
 perform from public.finance_control for update;
 if not public.finance_allowed() then raise exception 'Active membership required'; end if;
 role_name:=club_ops.office();
 if not coalesce((op='Create' and k in ('Welfare','Dispute')) or op in ('Yes','No'),false) and (auth.jwt()->>'aal') is distinct from 'aal2' then raise exception 'Authenticator verification required'; end if;
 select full_name into nm from public.profiles where id=actor;
 if op='Office' and role_name='Admin' then
 if k is null or k not in ('President','Treasurer','Auditor','General Secretary','Welfare Officer') then raise exception 'Unknown office'; end if;
 if person is not null and not exists(select from public.profiles where id=person and role='member' and membership_status in ('Active','Dues Paid') and id is distinct from (select secretary from public.finance_control)) then raise exception 'Choose an active member without a finance appointment'; end if;
 delete from club_ops.officers where office=k;
 if person is not null then insert into club_ops.officers values(k,person); end if;
 elsif op='Schedule' and role_name='Financial Secretary' then
 if amt is null or amt<0 or amt>99999999 or round(amt,2)<>amt then raise exception 'Invalid amount'; end if;
 insert into club_ops.billing values(true,actor,amt,(date_trunc('month',today)+interval '1 month')::date)
 on conflict(id) do update set owner_id=actor,amount=amt,begins=excluded.begins;
 elsif op='Identity' and role_name='Admin' then
 if length(payload::text)>8500 then raise exception 'Please shorten the content';end if;
 insert into club_ops.identity values(true,jsonb_build_object('email',payload->>'email','history',payload->>'history','welcome',payload->>'welcome','rules',payload->>'rules','crest',payload->>'crest','impact',payload->>'impact')) on conflict(id) do update set info=excluded.info;
 elsif op='Create' and (k in ('Welfare','Dispute') or (k in ('Meeting','Project','Poll') and role_name in ('Admin','General Secretary','President')) or (k in ('Expense','Budget') and role_name='Financial Secretary')) then
 if coalesce(length(note),0) not between 3 and 1200 or not isfinite(d) or d not between date '1900-01-01' and date '9999-12-31' then raise exception 'Check date and description'; end if;
 if k in ('Expense','Budget') and (amt is null or amt<=0 or amt>9999999999 or amt<>round(amt,2) or length(note)>180 or (k='Expense' and d>today)) then raise exception 'Invalid amount, date or description'; end if;
 if k='Poll' and d<today then raise exception 'Poll has expired'; end if;
 insert into club_ops.cases(kind,author,label,detail,amount,day) values(k,actor,nm,note,amt,d) returning id into subject;
 else
 select * into strict x from club_ops.cases where id=subject for update;
 k:=x.kind;
 if op in ('Yes','No') and k='Poll' and x.stage='Open' and today<=x.day then
 insert into club_ops.ballots values(subject,actor,op='Yes');return;
 elsif op='Close' and k='Poll' and today>x.day and role_name in ('Admin','General Secretary','President') then
 update club_ops.cases set stage='Closed' where id=subject;
 elsif k='Expense' and op in ('Approve','Reject') and x.author<>actor and
 ((role_name='Treasurer' and x.stage='Open') or (role_name='President' and x.stage='Verified' and actor<>x.first_review)) then
 update club_ops.cases set first_review=coalesce(first_review,actor),final_review=case when role_name='President' then actor end,
 stage=case when op='Reject' then 'Rejected' when role_name='Treasurer' then 'Verified' else 'Approved' end where id=subject;
 elsif op='Resolve' and x.stage='Open' and ((k='Dispute' and role_name='Financial Secretary') or (k='Welfare' and role_name='Welfare Officer') or (k in ('Meeting','Project') and role_name in ('Admin','General Secretary','President'))) and length(note) between 3 and 1200 then
 update club_ops.cases set stage='Closed',response=note,final_review=actor where id=subject;
 else raise exception 'Action unavailable for this role or stage'; end if;
 end if;
 insert into club_ops.history(actor,action,subject) values(actor,op||' '||coalesce(k,''),coalesce(subject::text,person::text,''));
 update public.finance_control set revision=revision+1 where singleton is true;
end $$;
revoke execute on function public.club_action(jsonb),public.club_overview(),public.finance_post(jsonb,uuid) from public,anon;
grant execute on function public.club_action(jsonb),public.club_overview(),public.finance_post(jsonb,uuid) to authenticated;
-- Preserve the private historical archive. No additional financial entries through member progress.
create function club_ops.archive_only() returns trigger language plpgsql as $$
begin
 if tg_table_name='contributions' then raise exception 'Use Club finances for new entries'; end if;
 if new.entry_type in ('annual_dues','event_levy','donation') or (tg_op='UPDATE' and old.entry_type in ('annual_dues','event_levy','donation')) then raise exception 'Use Club finances for new entries'; end if;
 return new;
end $$;
create trigger archive_progress before insert or update on public.member_progress for each row execute function club_ops.archive_only();
create trigger archive_money before insert or update on public.contributions for each row execute function club_ops.archive_only();

-- No scheduled charges until the verified secretary explicitly enables billing.
create function public.club_daily() returns integer language plpgsql security definer set search_path='' as $$
declare d date:=(now() at time zone 'Africa/Lagos')::date; p date:=date_trunc('month',d)::date; n integer; batch uuid:=gen_random_uuid();
begin
 perform from public.finance_control for update;
 insert into public.finance_events(actor,author,kind,member,person,note,amount,day,period,request_id,line)
 select b.owner_id,'Scheduled dues','Dues',m.id,m.full_name||' · '||coalesce(m.membership_number,left(m.id::text,8)),
 'Monthly dues '||to_char(p,'YYYY-MM'),b.amount,p,p,batch,row_number() over()::integer
 from club_ops.billing b join public.finance_control c on c.secretary=b.owner_id
 join public.profiles officer on officer.id=b.owner_id and officer.role='member' and officer.membership_status in ('Active','Dues Paid')
 cross join public.profiles m where b.amount>0 and b.begins<=p and (c.closed is null or c.closed<p)
 and m.role='member' and m.membership_status in ('Active','Dues Paid') and m.join_date<=p
 and not exists(select from public.finance_events e where e.kind='Dues' and e.member=m.id and e.period=p);
 get diagnostics n=row_count;
 if n>0 then update public.finance_control set revision=revision+1 where singleton is true; end if;
 -- Monthly statement reminders and upcoming maturities, delivered once per period.
 with live as (select * from public.finance_events e where not exists(select from public.finance_events r where r.kind='Reverse' and r.target=e.seq)),
 outstanding as (select member from live where period<p and kind in ('Dues','Levy','Payment') group by member having sum(case when kind='Payment' then -amount else amount end)>0)
 insert into public.notifications(user_id,type,related_id,title,body,href)
 select m.id,'announcement',md5('balance-'||p::text)::uuid,'Outstanding balance','Review your previous billing months in your statement.','/dashboard/ledger'
 from outstanding o join public.profiles m on m.id=o.member where m.membership_status in ('Active','Dues Paid') on conflict do nothing;
 with live as (select * from public.finance_events e where not exists(select from public.finance_events r where r.kind='Reverse' and r.target=e.seq))
 insert into public.notifications(user_id,type,related_id,title,body,href)
 select c.secretary,'announcement',md5('maturity-'||i.seq::text)::uuid,'Investment maturity','Review investment IJC-'||i.seq||' maturing on '||i.maturity,'/dashboard/finance'
 from live i cross join public.finance_control c join public.profiles o on o.id=c.secretary
 where i.kind='Investment' and i.maturity between d and d+14 and o.membership_status in ('Active','Dues Paid')
 and i.amount>coalesce((select sum(amount) from live r where r.kind='Redemption' and r.target=i.seq),0) on conflict do nothing;
 return n;
end $$;
revoke all on function public.club_daily() from public,anon,authenticated;
grant execute on function public.club_daily() to service_role;
create function club_ops.alert_payment() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if new.member is not null and new.kind in ('Payment','Dues','Levy') then
 insert into public.notifications(user_id,type,related_id,title,body,href)
 values(new.member,'announcement',gen_random_uuid(),'Financial statement updated',new.kind||' recorded · IJC-'||new.seq,'/dashboard/ledger');
 end if;
 return new;
end $$;
create trigger alert_payment after insert on public.finance_events for each row execute function club_ops.alert_payment();

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('expense-evidence','expense-evidence',false,5242880,array['application/pdf','image/jpeg','image/png']);
create function public.expense_file_allowed(object_name text, writing boolean)
returns boolean language sql stable security definer set search_path='' as $$
 select public.finance_allowed() and auth.jwt()->>'aal'='aal2' and exists(
 select from club_ops.cases c where c.kind='Expense'
 and split_part(object_name,'/',1)=c.id::text and object_name ~ '^[a-f0-9-]+/[a-f0-9-]+\.(pdf|jpg|png)$'
 and case when writing then c.author=auth.uid() and c.stage='Open' and club_ops.office()='Financial Secretary'
 else club_ops.office() in ('Financial Secretary','President','Treasurer','Auditor') end)
$$;
revoke execute on function public.expense_file_allowed(text,boolean) from public,anon;
grant execute on function public.expense_file_allowed(text,boolean) to authenticated;
create policy expense_upload on storage.objects for insert to authenticated with check(bucket_id='expense-evidence' and public.expense_file_allowed(name,true));
create policy expense_review on storage.objects for select to authenticated using(bucket_id='expense-evidence' and public.expense_file_allowed(name,false));
