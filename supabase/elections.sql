-- Apply once after operations.sql. Advisory poll data stays separate.
create schema ijc_vote;
revoke all on schema ijc_vote from public,anon,authenticated;
create table ijc_vote.contests(
 id uuid primary key default gen_random_uuid(), title text not null,
 starts timestamptz not null, ends timestamptz not null, public_key text not null unique,
 creator uuid not null, proposed jsonb, published jsonb, verifier uuid, published_at timestamptz,
 cancelled text, check(starts<ends));
create table ijc_vote.roster(
 contest uuid references ijc_vote.contests, member uuid, participated boolean not null default false,
 primary key(contest,member));
create table ijc_vote.nominees(
 contest uuid, member uuid, code uuid not null unique default gen_random_uuid(),
 label text not null, statement text not null, primary key(contest,member),
 foreign key(contest,member) references ijc_vote.roster);
-- Never store user IDs, submission times or sequential keys on the ballot.
create table ijc_vote.envelopes(
 contest uuid references ijc_vote.contests, sealed text not null, primary key(contest,sealed));
revoke all on all tables in schema ijc_vote from public,anon,authenticated;
create function ijc_vote.reviewer() returns boolean language sql stable security definer set search_path='' as $$
 select public.finance_allowed() and coalesce(auth.jwt()->>'aal'='aal2',false)
 and (public.is_admin() or club_ops.office()='Auditor')
$$;

create function public.election_list() returns jsonb language plpgsql stable security definer set search_path='' as $$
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
 'candidates',coalesce((select jsonb_agg(jsonb_build_object('code',n.code,'name',n.label,'statement',n.statement) order by n.label,n.code) from ijc_vote.nominees n where n.contest=c.id),'[]')
 ) order by c.ends desc) from ijc_vote.contests c left join ijc_vote.roster r on r.contest=c.id and r.member=auth.uid()),'[]'));
end $$;

create function public.election_action(payload jsonb) returns void language plpgsql security definer set search_path='' as $$
declare
 a uuid:=auth.uid(); op text:=payload->>'action'; c ijc_vote.contests; t text:=trim(payload->>'text');
 k text:=payload->>'key'; v text:=payload->>'sealed'; tally jsonb:=payload->'counts';
 b timestamptz; e timestamptz; n int; total int; ballot_count int;
begin
 if not public.finance_allowed() then raise exception 'Active membership required';end if;
 if op='create' then
 if not public.is_admin() then raise exception 'Verified admin required';end if;
 b:=(payload->>'starts')::timestamptz; e:=(payload->>'ends')::timestamptz;
 if not coalesce(length(t) between 3 and 100 and b>clock_timestamp() and e>b and isfinite(e)
 and k ~ '^[A-Za-z0-9+/]+=$' and length(k)=564 and octet_length(decode(k,'base64'))=422,false) then raise exception 'Check title, dates and 3072-bit key';end if;
 insert into ijc_vote.contests(title,creator,starts,ends,public_key) values(t,a,b,e,k) returning * into c;
 insert into ijc_vote.roster(contest,member) select c.id,id from public.profiles where membership_status in ('Active','Dues Paid') and role='member';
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
end $$;
create function public.election_envelopes(contest_id uuid) returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
 if not ijc_vote.reviewer() or not exists(select from ijc_vote.contests where id=contest_id and ends<=now() and cancelled is null and published is null and (creator=auth.uid() or proposed is not null)) then raise exception 'Tally unavailable';end if;
 if (select count(*) from ijc_vote.envelopes where contest=contest_id)<3 then raise exception 'Insufficient turnout';end if;
 return (select jsonb_agg(sealed order by sealed) from ijc_vote.envelopes where contest=contest_id);
end $$;
revoke execute on function public.election_list(),public.election_action(jsonb),public.election_envelopes(uuid) from public,anon;
grant execute on function public.election_list(),public.election_action(jsonb),public.election_envelopes(uuid) to authenticated;
