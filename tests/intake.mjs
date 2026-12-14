import { PGlite } from "@electric-sql/pglite";
import fs from "node:fs";
import assert from "node:assert/strict";
const db = new PGlite();
const [admin, sec, user] = Array.from({ length: 3 }, () => crypto.randomUUID());
await db.exec(`create role anon;create role service_role; create role authenticated;create publication supabase_realtime;create schema auth;
create function auth.uid() returns uuid language sql as $$select current_setting('app.id')::uuid$$;
create function auth.jwt() returns jsonb language sql as $$select jsonb_build_object('aal',current_setting('app.aal'))$$;
create table profiles(id uuid primary key,full_name text, membership_number text, role text,membership_status text);
insert into profiles values ('${admin}','Admin','1','admin','Active'),('${sec}','Sec','2','member','Active'),('${user}','User','3','member','Active');
create function is_admin() returns boolean language sql as $$select auth.uid()='${admin}' and auth.jwt()->>'aal'='aal2'$$;`);
await db.exec(fs.readFileSync("supabase/finance.sql", "utf8"));
const pres = crypto.randomUUID();
await db.exec(`insert into profiles values ('${pres}','President','4','member','Active');
create table contributions(id uuid,user_id uuid,status text,title text,date date,created_at timestamp,amount numeric);
insert into contributions values(gen_random_uuid(),'${user}','Paid','Test','2024-01-01',now(),50);
alter table profiles add column join_date date default '2020-01-01';
create table notifications(user_id uuid,type text,related_id uuid,title text,body text,href text);
create schema storage;
create table storage.buckets(id text,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);
create table storage.objects(bucket_id text,name text);
create table member_progress(entry_type text);`);
await db.exec(fs.readFileSync("supabase/operations.sql", "utf8"));
await db.exec(
  "alter table profiles add column date_of_birth date default '1990-01-02'",
);
await db.exec(fs.readFileSync("supabase/portal.sql", "utf8"));
await db.exec(`alter table profiles add column avatar_url text default 'secret',add column bio text,add column occupation text,add column share_avatar boolean default false,add column share_bio boolean default false,add column share_occupation boolean default false,add column share_join_date boolean default false,add column share_progress boolean default false,add column share_financial_activity boolean default false;
alter table member_progress add column id uuid default gen_random_uuid(),add column member_id uuid,add column title text,add column occurred_on date;
insert into member_progress(entry_type,member_id,title,occurred_on) values('project','${user}','School','2025-01-01');
create table events(id uuid default gen_random_uuid(),title text,event_date timestamptz,cancelled_at timestamptz);
create table event_attendance(member_id uuid,event_id uuid);
insert into events(title,event_date) values('AGM','2025-01-01');
insert into event_attendance select '${user}',id from events;`);
await db.exec(fs.readFileSync("supabase/transparency.sql", "utf8"));
const login = (id, aal = "aal2") =>
  db.exec(`set role authenticated; set app.id='${id}';set app.aal='${aal}'`);
const post = (kind, extra = {}) =>
  db.query("select finance_post($1,$2)", [
    JSON.stringify([
      { kind, day: "2025-01-01", amount: 100, note: "test", ...extra },
    ]),
    crypto.randomUUID(),
  ]);
await login(admin);
await post("Assign", { member: sec });
await db.exec("reset role");
await db.exec(fs.readFileSync("supabase/member_entries.sql", "utf8"));
const intake = async (op, payload = {}) =>
  (
    await db.query("select member_intake($1,$2) as result", [
      op,
      JSON.stringify(payload),
    ])
  ).rows[0].result;
const gift = {
  member: user,
  kind: "Giving",
  mode: "Gift",
  amount: 65,
  day: "2025-02-01",
  note: "Club project",
  reference: "gift-1",
};
await login(user);
await assert.rejects(intake("submit", gift));
await login(admin);
await intake("submit", gift);
await assert.rejects(intake("submit", gift));
await intake("submit", {
  ...gift,
  period: gift.day,
  reference: "dues-1",
  kind: "Dues",
  mode: "Both",
});
await login(user);
assert.equal((await intake("list", { member: user })).length, 0);
await login(sec);
const queue = await intake("list");
assert.equal(queue.length, 2);
for (const row of queue) {
  await intake("post", { id: row.id });
  await assert.rejects(intake("post", { id: row.id }));
}
await login(user);
assert.equal(
  (await intake("list", { member: user })).filter(
    (e) => e.stage === "Posted" && !e.reference,
  ).length,
  2,
);
await db.exec("reset role");
assert.deepEqual((await db.query("select kind,amount::int as amount from finance_events where kind <> 'Assign' order by kind")).rows,[{kind:"Dues",amount:65},{kind:"Income",amount:65},{kind:"Payment",amount:65}]);
await db.close();
