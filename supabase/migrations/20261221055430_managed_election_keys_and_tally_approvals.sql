create table ijc_vote.managed_keys (
  public_key text primary key,
  owner uuid not null,
  vault_secret uuid not null unique references vault.secrets(id) on delete restrict,
  created_at timestamptz not null default now(),
  contest uuid unique references ijc_vote.contests(id) on delete cascade
);

create table ijc_vote.managed_tally_approvals (
  contest uuid not null references ijc_vote.contests(id) on delete cascade,
  reviewer uuid not null,
  approved_at timestamptz not null default now(),
  computed_tally jsonb,
  primary key (contest, reviewer)
);

alter table ijc_vote.managed_keys enable row level security;
alter table ijc_vote.managed_tally_approvals enable row level security;
revoke all on ijc_vote.managed_keys, ijc_vote.managed_tally_approvals from public, anon, authenticated, service_role;

create function ijc_vote.managed_tally_ready(p_contest uuid, p_reviewer uuid)
returns boolean
language sql stable
set search_path = ''
as $$
  select exists(
    select 1 from ijc_vote.contests c
    where c.id=p_contest
      and c.ends<=now() and c.cancelled is null and c.published is null
      and (c.creator=p_reviewer)=(c.proposed is null)
      and exists(select from ijc_vote.managed_tally_approvals a where a.contest=c.id and a.reviewer=p_reviewer)
      and exists(select from ijc_vote.managed_tally_approvals a where a.contest=c.id and a.reviewer=c.creator)
      and exists(select from ijc_vote.managed_tally_approvals a where a.contest=c.id and a.reviewer<>c.creator)
      and (select count(*) from ijc_vote.envelopes where contest=c.id)>=3
  );
$$;

create function ijc_vote.remove_managed_key_secret()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
begin
  delete from vault.secrets where id=old.vault_secret;
  return old;
end;
$$;

create trigger remove_managed_key_secret
after delete on ijc_vote.managed_keys
for each row execute function ijc_vote.remove_managed_key_secret();

create function public.election_stage_managed_key(p_owner uuid, p_public_key text, p_private_key text)
returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  secret_id uuid;
begin
  if p_private_key is null or length(p_private_key) not between 1 and 10000 then
    raise exception 'Invalid election key';
  end if;
  delete from ijc_vote.managed_keys where contest is null and created_at <= now() - interval '15 minutes';

  secret_id := vault.create_secret(p_private_key, null, 'Idanre Club election private key');
  if not exists(select from vault.decrypted_secrets where id=secret_id and decrypted_secret=p_private_key) then
    raise exception 'Election key storage verification failed';
  end if;
  insert into ijc_vote.managed_keys(owner,public_key,vault_secret)
    values(p_owner,p_public_key,secret_id);
end;
$$;

create function public.election_approve_managed_tally(p_contest uuid, p_approve boolean)
returns boolean
language plpgsql security definer
set search_path = ''
as $$
declare
  c ijc_vote.contests;
  actor uuid := auth.uid();
begin
  if not coalesce(ijc_vote.reviewer(),false) then raise exception 'Verified reviewer required';end if;
  select * into c from ijc_vote.contests where id=p_contest for update;
  if not found or c.ends>now() or c.cancelled is not null or c.published is not null
     or not exists(select from ijc_vote.managed_keys where contest=p_contest)
     or (select count(*) from ijc_vote.envelopes where contest=p_contest)<3
  then raise exception 'Tally unavailable';end if;
  if p_approve then
    insert into ijc_vote.managed_tally_approvals(contest,reviewer) values(p_contest,actor)
      on conflict do nothing;
  end if;
  return ijc_vote.managed_tally_ready(p_contest,actor);
end;
$$;

create function public.election_managed_material(p_contest uuid,p_reviewer uuid)
returns jsonb
language plpgsql stable security definer
set search_path = ''
as $$
begin
  if not ijc_vote.managed_tally_ready(p_contest,p_reviewer) then raise exception 'Tally unavailable';end if;
  return (
    select jsonb_build_object(
      'publicKey',k.public_key,'privateKey',v.decrypted_secret,
      'candidates',(select jsonb_agg(code order by code) from ijc_vote.nominees where contest=p_contest),
      'envelopes',(select jsonb_agg(sealed order by sealed) from ijc_vote.envelopes where contest=p_contest)
    )
    from ijc_vote.managed_keys k
    join vault.decrypted_secrets v on v.id=k.vault_secret
    where k.contest=p_contest
  );
end;
$$;

create function public.election_record_managed_tally(p_contest uuid,p_reviewer uuid,p_counts jsonb)
returns void
language plpgsql security definer
set search_path = ''
as $$
begin
  perform from ijc_vote.contests where id=p_contest for update;
  if not ijc_vote.managed_tally_ready(p_contest,p_reviewer) then raise exception 'Tally unavailable';end if;
  update ijc_vote.managed_tally_approvals set computed_tally=p_counts
    where contest=p_contest and reviewer=p_reviewer;
end;
$$;

revoke all on function ijc_vote.managed_tally_ready(uuid,uuid), ijc_vote.remove_managed_key_secret()
  from public,anon,authenticated,service_role;
revoke all on function public.election_stage_managed_key(uuid,text,text),
  public.election_managed_material(uuid,uuid), public.election_record_managed_tally(uuid,uuid,jsonb)
  from public,anon,authenticated;
grant execute on function public.election_stage_managed_key(uuid,text,text),
  public.election_managed_material(uuid,uuid), public.election_record_managed_tally(uuid,uuid,jsonb) to service_role;
revoke all on function public.election_approve_managed_tally(uuid,boolean) from public,anon;
grant execute on function public.election_approve_managed_tally(uuid,boolean) to authenticated;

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
 managed_owner uuid;
begin
 if not public.finance_allowed() then raise exception 'Active membership required';end if;
 if op='create' then
 if not coalesce(public.is_admin(),false) or auth.jwt()->>'aal' is distinct from 'aal2' then raise exception 'Verified admin required';end if;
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
 select owner into managed_owner from ijc_vote.managed_keys
 where public_key=k and contest is null and created_at > now() - interval '15 minutes' for update;
 if not found or managed_owner is distinct from a then
   raise exception 'Automatic election key setup is required';
 end if;
 insert into ijc_vote.contests(title,creator,starts,ends,public_key,office,term_start)
 values(t,a,b,e,k,target_office,term_date) returning * into c;
 update ijc_vote.managed_keys set contest=c.id where public_key=k;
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
 if exists(select from ijc_vote.managed_keys where contest=c.id) and (
   not ijc_vote.managed_tally_ready(c.id, a)
   or not exists(select from ijc_vote.managed_tally_approvals
     where contest=c.id and reviewer=a and computed_tally=tally)
 ) then raise exception 'Run the automatic count before submitting';end if;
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

CREATE OR REPLACE FUNCTION public.election_envelopes(contest_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
 if exists(select from ijc_vote.managed_keys where contest=contest_id) then
   raise exception 'This election uses automatic tallying';
 end if;
 if not ijc_vote.reviewer() or not exists(select from ijc_vote.contests where id=contest_id and ends<=now() and cancelled is null and published is null and (creator=auth.uid() or proposed is not null)) then raise exception 'Tally unavailable';end if;
 if (select count(*) from ijc_vote.envelopes where contest=contest_id)<3 then raise exception 'Insufficient turnout';end if;
 return (select jsonb_agg(sealed order by sealed) from ijc_vote.envelopes where contest=contest_id);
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
 'managedKey',exists(select from ijc_vote.managed_keys m where m.contest=c.id),
 'tallyApproved',ijc_vote.reviewer() and exists(select from ijc_vote.managed_tally_approvals a where a.contest=c.id and a.reviewer=auth.uid()),
 'tallyReady',ijc_vote.reviewer() and ijc_vote.managed_tally_ready(c.id, auth.uid()),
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
