import { vector } from "@electric-sql/pglite-pgvector";
import { PGlite } from "@electric-sql/pglite";
import fs from "node:fs";
import assert from "node:assert/strict";
const db = new PGlite({ extensions: { vector } });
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
  "create schema extensions;alter table profiles add foreign key(id) references profiles(id);grant usage on schema auth to authenticated,anon;",
);
await db.exec(fs.readFileSync("supabase/intelligence.sql", "utf8"));
const login = (id, level = "aal2") =>
  db.exec(`set role authenticated; set app.id='${id}'; set app.aal='${level}'`);
const manage = async (action, payload) =>
  (
    await db.query("select jubilant_manage($1,$2) r", [
      action,
      JSON.stringify(payload),
    ])
  ).rows[0].r;
const search = async () =>
  (await db.query("select jubilant_search('quorum') r")).rows[0].r;
await login(admin, "aal1");
await assert.rejects(manage("list", {}));
await login(admin);
const draft = {
  title: "Example quorum",
  kind: "Constitution",
  audience: "Members",
  body: "Sample quorum test, not a club rule.",
};
const id = await manage("draft", draft);
assert.equal((await search()).length, 0);
await manage("index", {
  id,
  vectors: [{ part: 1, embedding: Array(384).fill(0.1) }],
});
await manage("approve", { id });
await login(user, "aal1");
assert.equal((await search()).length, 1);
await assert.rejects(manage("archive", { id }));
await db.exec(
  "insert into jubilant_history(thread,mode,turns) values(gen_random_uuid(),'club','[]')",
);
await login(admin);
assert.equal((await db.query("select * from jubilant_history")).rows.length, 0);
await db.exec("set role anon;set app.aal='aal1'");
assert.equal((await search()).length, 0);
await login(admin);
const replace = await manage("draft", {
  ...draft,
  replaces: id,
  audience: "Public",
});
await manage("approve", { id: replace });
await db.exec("set role anon;set app.aal='aal1'");
assert.equal((await search())[0].id, replace);
await login(admin);
await manage("archive", { id: replace });
assert.equal((await search()).length, 0);
await db.close();
console.log(
  "Knowledge access, approval, replacement and private memory passed",
);
