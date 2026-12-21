-- Turn a verified publication into an in-app notice and a guarded appointment.
alter table ijc_vote.contests
  add column office text,
  add column term_start date,
  add constraint contest_office_term_pair check ((office is null) = (term_start is null));

create table ijc_vote.appointments (
  contest uuid primary key references ijc_vote.contests(id) on delete cascade,
  winner uuid not null,
  previous_holder uuid,
  status text not null check (status in ('scheduled','assigned','approval_required','review_required')),
  applied_at timestamptz
);
alter table ijc_vote.appointments enable row level security;
revoke all on ijc_vote.appointments from public, anon, authenticated;

create function ijc_vote.auto_appointment_allowed(p_office text)
returns boolean language sql stable set search_path = '' as $$
  select exists (
    select 1 from club_ops.role_catalog r
    where r.name=p_office and r.assignable and r.permission_key='member'
      and lower(r.name) not in (
        'member','admin','administrator','financial secretary','treasurer','auditor',
        'president','secretary','general secretary','welfare officer','social/ welfare director'
      )
  )
$$;
revoke all on function ijc_vote.auto_appointment_allowed(text) from public, anon, authenticated;

create function public.election_offices()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_admin() or (auth.jwt()->>'aal') is distinct from 'aal2' then
    raise exception 'Verified administrator required';
  end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object('name', r.name, 'automatic', ijc_vote.auto_appointment_allowed(r.name)) order by r.sort_order, r.name)
    from club_ops.role_catalog r
    where r.name<>'Member' and (r.assignable or r.permission_key='finance')
  ), '[]'::jsonb);
end
$$;
revoke all on function public.election_offices() from public, anon;
grant execute on function public.election_offices() to authenticated;

CREATE OR REPLACE FUNCTION public.election_action(payload jsonb)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
 a uuid:=auth.uid(); op text:=payload->>'action'; c ijc_vote.contests; t text:=trim(payload->>'text');
 k text:=payload->>'key'; v text:=payload->>'sealed'; tally jsonb:=payload->'counts';
 b timestamptz; e timestamptz; n int; total int; ballot_count int;
 target_office text := nullif(trim(payload->>'office'), '');
 term_date date;
begin
 if not public.finance_allowed() then raise exception 'Active membership required';end if;
 if op='create' then
 if not public.is_admin() then raise exception 'Verified admin required';end if;
 b:=(payload->>'starts')::timestamptz; e:=(payload->>'ends')::timestamptz;
 if not coalesce(length(t) between 3 and 100 and b>clock_timestamp() and e>b and isfinite(e)
 and k ~ '^[A-Za-z0-9+/]+=$' and length(k)=564 and octet_length(decode(k,'base64'))=422,false) then raise exception 'Check title, dates and 3072-bit key';end if;
 if target_office is not null then
   term_date := nullif(payload->>'termStart', '')::date;
   if term_date is null or not isfinite(term_date) or term_date < (e at time zone 'Africa/Lagos')::date then
     raise exception 'Term start must be on or after the voting end date (WAT)';
   end if;
   if not exists(select 1 from club_ops.role_catalog where name=target_office and (assignable or permission_key='finance') and name<>'Member') then
     raise exception 'Choose a club office from the election office list';
   end if;
 elsif payload ? 'termStart' then
   raise exception 'Choose a club office';
 end if;
 insert into ijc_vote.contests(title,creator,starts,ends,public_key,office,term_start)
 values(t,a,b,e,k,target_office,term_date) returning * into c;
 insert into ijc_vote.roster(contest,member) select c.id,p.id from public.profiles p where p.membership_status in ('Active','Dues Paid') and p.role='member'
   and (target_office is null or not exists(select 1 from club_ops.test_accounts t where t.member=p.id));
 get diagnostics n=row_count;
 if n<3 then raise exception 'At least three eligible members required';end if;
 return;
 end if;
 select * into strict c from ijc_vote.contests where id=(payload->>'id')::uuid for update;
 if c.cancelled is not null or c.published is not null then raise exception 'Election finalised';end if;
 if op='cancel' and public.is_admin() and length(t) between 5 and 250 and not exists(select from ijc_vote.envelopes where contest=c.id) then
 update ijc_vote.contests set cancelled=t where id=c.id;return;
 end if;
 if op in ('stand','withdraw','vote') then
 perform from ijc_vote.roster where contest=c.id and member=a;
 if not found then raise exception 'Not on this electoral roll';end if;
 if op in ('stand','withdraw') and clock_timestamp()<c.starts then
 if op='withdraw' then delete from ijc_vote.nominees where contest=c.id and member=a;return;end if;
 if coalesce(length(t),0) not between 3 and 500 then raise exception 'Statement required';end if;
 insert into ijc_vote.nominees(contest,member,label,statement)
 select c.id,a,full_name||' · '||coalesce(membership_number,left(a::text,8)),t from public.profiles where id=a;
 return;
 end if;
 if op='vote' and clock_timestamp()>=c.starts and clock_timestamp()<c.ends and (select count(*) from ijc_vote.nominees where contest=c.id)>=2 then
 if not coalesce(v ~ '^[a-zA-Z0-9+/]+$' and length(v)=512 and octet_length(decode(v,'base64'))=384,false) then raise exception 'Malformed encrypted ballot';end if;
 update ijc_vote.roster set participated=true where contest=c.id and member=a and not participated;
 if not found then raise exception 'Already voted';end if;
 insert into ijc_vote.envelopes values(c.id,v);return;
 end if;
 end if;
 if op='count' and clock_timestamp()>=c.ends and ijc_vote.reviewer() then
 select count(*) into ballot_count from ijc_vote.envelopes where contest=c.id;
 if ballot_count<3 then raise exception 'Fewer than three votes. Results withheld.';end if;
 if jsonb_typeof(tally) is distinct from 'object' then raise exception 'Invalid tally';end if;
 select count(*) into n from ijc_vote.nominees where contest=c.id;
 if (select count(*) from jsonb_object_keys(tally))<>n+2
 or not (tally ?& array['abstain','invalid'])
 or exists(select from ijc_vote.nominees where contest=c.id and not (tally ? code::text))
 or exists(select from jsonb_each(tally) where jsonb_typeof(value)<>'number' or value::text !~ '^[0-9]{1,8}$')
 then raise exception 'Invalid tally categories';end if;
 select sum(value::integer) into total from jsonb_each_text(tally);
 if total<>ballot_count then raise exception 'Ballot count mismatch';end if;
 if a=c.creator and c.proposed is null then update ijc_vote.contests set proposed=tally where id=c.id;return;end if;
 if a<>c.creator and c.proposed is not null then
 if tally<>c.proposed then raise exception 'Independent count disagrees. Publication blocked.';end if;
 update ijc_vote.contests set published=tally,verifier=a,published_at=clock_timestamp() where id=c.id;return;
 end if;
 end if;
 raise exception 'Action unavailable for this role or time window';
end $function$;

CREATE OR REPLACE FUNCTION public.election_list()
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
 if not public.finance_allowed() then raise exception 'Active membership required';end if;
 return jsonb_build_object('admin',public.is_admin(),'reviewer',ijc_vote.reviewer(),
 'elections',coalesce((select jsonb_agg(jsonb_build_object(
 'id',c.id,'title',c.title,'starts',c.starts,'ends',c.ends,'key',c.public_key,
 'owner',c.creator=auth.uid(),'cancelled',c.cancelled,
 'eligible',r.member is not null,'voted',coalesce(r.participated,false),
 'nominated',exists(select from ijc_vote.nominees n where n.contest=c.id and n.member=auth.uid()),
 'phase',case when c.cancelled is not null then 'Cancelled' when c.published is not null then 'Published'
 when now()<c.starts then 'Nominations' when now()>=c.ends then 'Closed'
 when (select count(*) from ijc_vote.nominees n where n.contest=c.id)<2 then 'Insufficient candidates' else 'Voting' end,
 'eligibleCount',(select count(*) from ijc_vote.roster rr where rr.contest=c.id),
 'turnout',case when now()>=c.ends then (select count(*) from ijc_vote.envelopes b where b.contest=c.id) end,
 'pending',c.proposed is not null,'results',c.published,'publishedAt',c.published_at,
 'office',c.office,'termStart',c.term_start,
 'appointmentStatus',(select status from ijc_vote.appointments where contest=c.id),
 'candidates',coalesce((select jsonb_agg(jsonb_build_object('code',n.code,'name',n.label,'statement',n.statement) order by n.label,n.code) from ijc_vote.nominees n where n.contest=c.id),'[]')
 ) order by c.ends desc) from ijc_vote.contests c left join ijc_vote.roster r on r.contest=c.id and r.member=auth.uid()),'[]'));
end $function$;

create function ijc_vote.publish_outcome()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  leader_count integer;
  winner_id uuid;
  winner_name text;
  incumbent uuid;
  appointment_status text;
  outcome text;
begin
  if new.published_at is null or new.published_at < new.ends
    or new.cancelled is not null or new.verifier is null
    or new.verifier = new.creator or new.proposed is distinct from new.published then
    raise exception 'Only an independently verified result can be published';
  end if;
  if exists(select 1 from club_ops.test_accounts where member in (new.creator, new.verifier)) then
    return new;
  end if;

  with tally as (
    select n.member, split_part(n.label, ' · ', 1) as label,
      coalesce((new.published->>n.code::text)::integer, 0) as votes
    from ijc_vote.nominees n
    where n.contest=new.id
  ), leaders as (
    select member, label from tally where votes>0 and votes=(select max(votes) from tally)
  )
  select count(*), (array_agg(member))[1], (array_agg(label))[1]
  into leader_count,winner_id,winner_name from leaders;

  if leader_count=0 then
    outcome := 'No winner was declared.';
  elsif leader_count>1 then
    outcome := 'The result was tied. No winner was declared.';
  else
    outcome := 'Winner: ' || coalesce(nullif(winner_name,''), 'See the published result') || '.';
    if new.office is not null then
      select person into incumbent from club_ops.officers where office=new.office;
      if not exists(
        select 1 from public.profiles p where p.id=winner_id and p.role='member'
          and p.membership_status in ('Active','Dues Paid')
          and not exists(select 1 from club_ops.test_accounts where member=p.id)
      ) then
        appointment_status := 'review_required';
      elsif not ijc_vote.auto_appointment_allowed(new.office) then
        appointment_status := 'approval_required';
      else
        appointment_status := 'scheduled';
      end if;
      insert into ijc_vote.appointments(contest,winner,previous_holder,status)
      values(new.id,winner_id,incumbent,appointment_status)
      on conflict (contest) do nothing;
    end if;
  end if;

  insert into public.notifications(user_id,type,related_id,title,body,href)
  select p.id,'announcement',new.id,'Election result published',
    new.title || '. ' || outcome, '/dashboard/elections?view=history#contest-' || new.id::text
  from public.profiles p where p.role='member' and p.membership_status in ('Active','Dues Paid')
    and not exists(select 1 from club_ops.test_accounts where member=p.id)
  on conflict (user_id,type,related_id) do nothing;
  return new;
end
$$;
revoke all on function ijc_vote.publish_outcome() from public, anon, authenticated;
create trigger publish_verified_election_outcome after update of published on ijc_vote.contests
  for each row when (old.published is null and new.published is not null)
  execute function ijc_vote.publish_outcome();

create function ijc_vote.apply_due_appointments()
returns integer language plpgsql security definer set search_path = '' as $$
declare
  item record;
  incumbent uuid;
  applied integer := 0;
begin
  -- Serialize with existing appointments and Test account expiry.
  perform from public.finance_control for update;
  for item in
    select a.contest,a.winner,a.previous_holder,c.office,c.verifier,c.term_start
    from ijc_vote.appointments a join ijc_vote.contests c on c.id=a.contest
    where a.status='scheduled' and c.term_start <= (now() at time zone 'Africa/Lagos')::date
    order by c.term_start,c.published_at,c.id
    for update of a skip locked
  loop
    select person into incumbent from club_ops.officers where office=item.office;
    if not ijc_vote.auto_appointment_allowed(item.office) then
      update ijc_vote.appointments set status='approval_required' where contest=item.contest;
      continue;
    end if;
    if (incumbent is distinct from item.previous_holder and incumbent is distinct from item.winner)
      or not exists (
        select 1 from public.profiles p where p.id=item.winner and p.role='member'
          and p.membership_status in ('Active','Dues Paid')
          and not exists(select 1 from club_ops.test_accounts where member=p.id)
      )
      or exists(select 1 from club_ops.officers where person=item.winner and office<>item.office)
      or exists(select 1 from public.finance_control where secretary=item.winner)
    then
      update ijc_vote.appointments set status='review_required' where contest=item.contest;
      continue;
    end if;

    insert into club_ops.officers(office,person) values(item.office,item.winner)
    on conflict (office) do update set person=excluded.person
      where club_ops.officers.person is distinct from excluded.person;
    insert into club_ops.history(actor,action,subject)
    values(item.verifier,'Election appointment ' || item.office,
      jsonb_build_object('contest',item.contest,'previous_holder',incumbent,'winner',item.winner)::text);
    update public.finance_control set revision=revision+1 where singleton;
    update ijc_vote.appointments set status='assigned',applied_at=now() where contest=item.contest;
    applied:=applied+1;
  end loop;
  return applied;
end
$$;
revoke all on function ijc_vote.apply_due_appointments() from public, anon, authenticated;

select cron.schedule('club-election-appointments', '*/5 * * * *', 'select ijc_vote.apply_due_appointments();');
