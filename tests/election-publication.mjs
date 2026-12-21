import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";

const db = new PGlite();
try {
  await db.exec(`
    create role anon;
    create role authenticated;
    create schema auth;
    create schema cron;
    create schema club_ops;
    create schema ijc_vote;
    create function cron.schedule(text,text,text) returns bigint language sql as $$select 1::bigint$$;
    create table auth.users(id uuid primary key,email text,raw_user_meta_data jsonb);
    create table public.profiles(id uuid primary key,full_name text,role text,membership_status text);
    create function auth.make_profile() returns trigger language plpgsql as $$
    begin
      insert into public.profiles values(new.id,new.raw_user_meta_data->>'full_name','member','Pending');
      return new;
    end $$;
    create trigger create_profile after insert on auth.users for each row execute function auth.make_profile();
    create table club_ops.test_accounts(member uuid primary key, marked_by uuid);
    create table club_ops.role_catalog(name text primary key, permission_key text, assignable boolean, sort_order integer default 0);
    insert into club_ops.role_catalog(name,permission_key,assignable) values ('Financial Secretary','finance',false);
    create table club_ops.officers(office text primary key,person uuid unique);
    create table club_ops.history(actor uuid,action text,subject text);
    create table public.finance_control(singleton boolean,secretary uuid,revision integer default 0);
    insert into public.finance_control(singleton) values(true);
    create table public.notifications(user_id uuid,type text,related_id uuid,title text,body text,href text,
      unique(user_id,type,related_id));
    create table ijc_vote.contests(id uuid primary key,title text,creator uuid,starts timestamptz,ends timestamptz,
      public_key text unique,proposed jsonb,published jsonb,verifier uuid,published_at timestamptz,cancelled text);
    create table ijc_vote.roster(contest uuid,member uuid,participated boolean);
    create table ijc_vote.nominees(contest uuid,member uuid,code uuid,label text,statement text);
  `);
  await db.exec(readFileSync("supabase/migrations/20261221054206_publish_election_outcomes_and_appointments.sql", "utf8"));
  await db.exec(`do $test$
declare
  organizer uuid:=gen_random_uuid(); reviewer uuid:=gen_random_uuid();
  winner_id uuid:=gen_random_uuid(); runner_up uuid:=gen_random_uuid(); other_member uuid:=gen_random_uuid();
  pending_member uuid:=gen_random_uuid(); test_member uuid:=gen_random_uuid();
  winner_code uuid:=gen_random_uuid(); runner_code uuid:=gen_random_uuid();
  first_contest uuid:=gen_random_uuid(); tied_contest uuid:=gen_random_uuid(); elevated_contest uuid:=gen_random_uuid();
  ordinary_office text:='Election appointment QA '||left(gen_random_uuid()::text,8);
  counts jsonb; tied jsonb;
  day_wat date:=(now() at time zone 'Africa/Lagos')::date;
  expected_recipients integer;
begin
  insert into auth.users(id,email,raw_user_meta_data)
  select u,u::text||'@example.invalid','{"full_name":"Election verification"}'::jsonb
  from unnest(array[organizer,reviewer,winner_id,runner_up,other_member,pending_member,test_member]) u;
  update public.profiles set membership_status='Active' where id in (winner_id,runner_up,other_member,test_member);
  insert into club_ops.test_accounts(member,marked_by) values(test_member,organizer);
  insert into club_ops.role_catalog(name,permission_key,assignable) values(ordinary_office,'member',true);

  insert into ijc_vote.contests(id,title,creator,starts,ends,public_key,office,term_start)
  values
    (first_contest,'QA Ordinary',organizer,now()-interval '2 hours',now()-interval '1 hour',gen_random_uuid()::text,ordinary_office,day_wat+1),
    (tied_contest,'QA Tie',organizer,now()-interval '2 hours',now()-interval '1 hour',gen_random_uuid()::text,ordinary_office,day_wat),
    (elevated_contest,'QA Elevated',organizer,now()-interval '2 hours',now()-interval '1 hour',gen_random_uuid()::text,'Financial Secretary',day_wat);
  insert into ijc_vote.roster(contest,member)
  select c,m from unnest(array[first_contest,tied_contest,elevated_contest]) c cross join unnest(array[winner_id,runner_up]) m;
  insert into ijc_vote.nominees(contest,member,code,label,statement)
  values(first_contest,winner_id,winner_code,'Winner · 100','Verification'),(first_contest,runner_up,runner_code,'Other · 101','Verification');
  counts:=jsonb_build_object(winner_code::text,2,runner_code::text,1,'abstain',0,'invalid',0);
  update ijc_vote.contests set proposed=counts where id=first_contest;
  if exists(select 1 from public.notifications where related_id=first_contest) then raise exception 'Unpublished tally notified members';end if;
  update ijc_vote.contests set published=counts,verifier=reviewer,published_at=now() where id=first_contest;
  update ijc_vote.contests set published=counts where id=first_contest;

  select count(*) into expected_recipients
  from public.profiles p where p.role='member' and p.membership_status in ('Active','Dues Paid')
    and not exists(select 1 from club_ops.test_accounts t where t.member=p.id);
  if (select count(*) from public.notifications where related_id=first_contest)<>expected_recipients
    or (select count(*) from public.notifications where related_id=first_contest and user_id=other_member and body like '%Winner: Winner.%')<>1
    or exists(select 1 from public.notifications where related_id=first_contest and user_id in (test_member,pending_member))
  then raise exception 'Result notification audience or idempotency failed'; end if;

  if ijc_vote.apply_due_appointments()<>0 then raise exception 'Future term appointed early'; end if;
  update ijc_vote.contests set term_start=day_wat where id=first_contest;
  if ijc_vote.apply_due_appointments()<>1 then raise exception 'Due appointment not applied'; end if;
  if ijc_vote.apply_due_appointments()<>0 or not exists(select 1 from club_ops.officers where office=ordinary_office and person=winner_id)
    or (select count(*) from club_ops.history where action='Election appointment '||ordinary_office)<>1
  then raise exception 'Duplicate appointment or missing audit';end if;

  winner_code:=gen_random_uuid();runner_code:=gen_random_uuid();
  insert into ijc_vote.nominees(contest,member,code,label,statement)
  values(tied_contest,winner_id,winner_code,'Winner','Verification'),(tied_contest,runner_up,runner_code,'Other','Verification');
  tied:=jsonb_build_object(winner_code::text,2,runner_code::text,2,'abstain',0,'invalid',0);
  update ijc_vote.contests set proposed=tied,published=tied,verifier=reviewer,published_at=now() where id=tied_contest;
  if exists(select 1 from ijc_vote.appointments where contest=tied_contest)
    or not exists(select 1 from public.notifications where related_id=tied_contest and body like '%result was tied%')
  then raise exception 'Tie handling failed';end if;

  winner_code:=gen_random_uuid();runner_code:=gen_random_uuid();
  insert into ijc_vote.nominees(contest,member,code,label,statement)
  values(elevated_contest,winner_id,winner_code,'Winner','Verification'),(elevated_contest,runner_up,runner_code,'Other','Verification');
  counts:=jsonb_build_object(winner_code::text,2,runner_code::text,1,'abstain',0,'invalid',0);
  update ijc_vote.contests set proposed=counts,published=counts,verifier=reviewer,published_at=now() where id=elevated_contest;
  if ijc_vote.apply_due_appointments()<>0 or not exists(
    select 1 from ijc_vote.appointments where contest=elevated_contest and status='approval_required'
  ) then raise exception 'Elevated office was not passed to approval'; end if;
end
$test$;`);
  const { rows } = await db.query("select status from ijc_vote.appointments order by status");
  assert.deepEqual(rows.map(row => row.status), ["approval_required","assigned"]);
  console.log("Verified election announcements, future terms, ties, repeat safety, and protected office roles");
} finally {
  await db.close();
}
