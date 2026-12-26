import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {PGlite} from "@electric-sql/pglite";
const db=new PGlite();
try {
 await db.exec(`create schema auth;create schema club_ops;create role anon;create role authenticated;create role service_role;
 create table auth.users(id uuid primary key,deleted_at timestamptz,banned_until timestamptz);
 create table public.profiles(id uuid primary key,role text,membership_status text);
 create table club_ops.test_accounts(member uuid);
 create table public.club_notice_preferences(id boolean primary key,action_reminders boolean,weekly_briefings boolean);
 create table public.club_meeting_actions(id uuid primary key,assignee uuid,status text,due_date date);
 create table public.notifications(user_id uuid,type text,related_id uuid,title text,body text,href text,unique(user_id,type,related_id));
 insert into public.club_notice_preferences values(true,true,true);
 insert into auth.users(id) select ('00000000-0000-0000-0000-00000000000'||i)::uuid from generate_series(1,5) i;
 insert into public.profiles select id,case when right(id::text,1)='2' then 'admin' else 'member' end,case when right(id::text,1)='3' then 'Suspended' else 'Active' end from auth.users;
 insert into club_ops.test_accounts select id from auth.users where right(id::text,1)='4';
 update auth.users set banned_until=now()+interval '1 day' where right(id::text,1)='5';
 insert into public.club_meeting_actions select id,id,'Pending',current_date-1 from auth.users where right(id::text,1)<>'2';`);
 await db.exec(readFileSync("supabase/operational_notices.sql","utf8"));
 const count=async()=>Number((await db.query("select public.club_operational_notices() n")).rows[0].n);
 assert.equal(await count(),2);assert.equal(await count(),0);
 assert.deepEqual((await db.query("select right(user_id::text,1) id from public.notifications order by id")).rows.map(r=>r.id),["1","2"]);
 assert.equal((await db.query("select has_function_privilege('authenticated','public.club_operational_notices()','EXECUTE') allowed")).rows[0].allowed,false);
 await db.exec("update public.club_notice_preferences set action_reminders=false,weekly_briefings=false; delete from public.notifications");
 assert.equal(await count(),0);
 console.log("Scheduled notices, permissions, deduplication and eligibility passed");
}finally{await db.close();}
