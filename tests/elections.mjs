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
const action = (a) => db.query("select club_action($1)", [JSON.stringify(a)]);
const overview = async () =>
  (await db.query("select club_overview() as data")).rows[0].data;
const login = (id, aal = "aal2") =>
  db.exec(`set role authenticated; set app.id='${id}';set app.aal='${aal}'`);
const post = (kind, extra = {}) =>
  db.query("select finance_post($1,$2)", [
    JSON.stringify([
      { kind, day: "2025-01-01", amount: 100, note: "test", ...extra },
    ]),
    crypto.randomUUID(),
  ]);
import {
  prepare,
  seal,
  unlock,
  count,
} from "../src/app/dashboard/elections/ballot.ts";
await db.exec(fs.readFileSync("supabase/elections.sql", "utf8"));
const password = crypto.randomUUID();
const file = await prepare(password);
const { key, publicKey } = await unlock(file, password);
await assert.rejects(unlock(file, "wrong password"));
const call = (payload) =>
  db.query("select election_action($1)", [JSON.stringify(payload)]);
const list = async () =>
  (await db.query("select election_list() as x")).rows[0].x.elections;
const envelopes = async (id) =>
  (await db.query("select election_envelopes($1) as x", [id])).rows[0].x;
const config = {
  action: "create",
  text: "Club President",
  key: publicKey,
  starts: "2090-01-01",
  ends: "2091-01-01",
};
await login(user);
await assert.rejects(call(config));
await login(admin);
await action({ action: "Office", kind: "Auditor", person: pres });
await call(config);
const [{ id }] = await list();
for (const member of [user, sec]) {
  await login(member, "aal1");
  await call({ action: "stand", id, text: "My platform" });
  await assert.rejects(
    call({ action: "stand", id, text: "Second nomination" }),
  );
}
const options = (await list())[0].candidates.map((c) => c.code);
const vote = async (choice) =>
  call({ action: "vote", id, sealed: await seal(publicKey, id, choice) });
await assert.rejects(vote(options[0]));
await db.exec(
  "reset role; update ijc_vote.contests set starts=now()-interval '1 day'",
);
await login(admin);
await assert.rejects(vote(options[0]));
await login(user, "aal1");
await assert.rejects(call({ action: "withdraw", id }));
await assert.rejects(call({ action: "vote", id, sealed: "invalid" }));
await vote(options[0]);
await assert.rejects(vote(options[1]), /Already voted/);
await assert.rejects(db.query("select * from ijc_vote.envelopes"));
await login(sec);
await vote(options[0]);
await login(admin);
await assert.rejects(envelopes(id));
await db.exec(
  "reset role; update ijc_vote.contests set ends=now()-interval '1 minute'",
);
await login(admin);
await assert.rejects(envelopes(id), /Insufficient turnout/);
await db.exec(
  "reset role; update ijc_vote.contests set ends=now()+interval '1 minute'",
);
await login(pres);
await vote("abstain");
await db.exec(
  "reset role; update ijc_vote.contests set ends=now()-interval '1 minute'",
);
await login(user);
await assert.rejects(envelopes(id));
await login(admin);
const encrypted = await envelopes(id);
assert.equal(new Set(encrypted).size, 3);
const counts = await count(key, id, options, encrypted);
assert.equal(counts[options[0]], 2);
assert.equal(counts.abstain, 1);
assert.equal((await count(key, "different", options, encrypted)).invalid, 3);
await call({ action: "count", id, counts });
await assert.rejects(call({ action: "count", id, counts }));
assert.equal((await list())[0].results, null);
await login(pres, "aal1");
await assert.rejects(envelopes(id));
await login(pres);
const second = await count(key, id, options, await envelopes(id));
await assert.rejects(
  call({ action: "count", id, counts: { ...second, abstain: 0, invalid: 1 } }),
  /disagrees/,
);
await call({ action: "count", id, counts: second });
await assert.rejects(envelopes(id));
await login(user);
assert.deepEqual((await list())[0].results, counts);
await db.exec(
  "reset role;update profiles set membership_status='Suspended' where role='member'",
);
await login(user);
await assert.rejects(list());
console.log("Election and cryptography checks passed");
await db.close();
