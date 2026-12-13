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
await login(admin);
await post("Assign", { member: sec });
await assert.rejects(post("Income"), /Secretary/);
await login(user);
await db.query("select finance_read()");
await assert.rejects(post("Income"), /Secretary/);
await assert.rejects(db.query("delete from finance_events"), /permission/);
await login(sec, "aal1");
await assert.rejects(post("Income"), /Verif/);
await login(sec);
const bill = { member: user, period: "2025-01-01" };
await post("Dues", bill);
await post("Payment", bill);
await assert.rejects(post("Payment", bill), /overpayment/);
await assert.rejects(post("Reverse", { target: 2 }), /overpayment/);
await post("Reverse", { target: 3 });
await post("Investment", { rate: 16.8, maturity: "2026-01-01" });
const id = (await db.query("select finance_read() as data")).rows[0].data
  .events[0].seq;
await post("Redemption", { target: id });
await assert.rejects(post("Redemption", { target: id }), /investment balance/);
await login(admin);
await action({ action: "Office", kind: "President", person: pres });
await action({ action: "Office", kind: "Treasurer", person: user });
await login(sec);
const source = (await overview()).archive[0].id;
await post("Legacy", { source });
await assert.rejects(post("Legacy", { source }));
await action({
  action: "Create",
  kind: "Expense",
  detail: "Rent",
  amount: 250,
  day: "2025-02-01",
});
const approval = (await overview()).cases[0].id;
const fileAccess = async (write) =>
  (
    await db.query("select expense_file_allowed($1,$2) as ok", [
      approval + "/aaaa.pdf",
      write,
    ])
  ).rows[0].ok;
assert.equal(await fileAccess(true), true);
await login(admin);
assert.equal(await fileAccess(false), false);
await login(sec);
await assert.rejects(post("Expense", { approval }));
await login(user);
await action({ action: "Approve", id: approval });
await login(pres);
await action({ action: "Approve", id: approval });
await login(sec);
await post("Expense", { approval });
await assert.rejects(post("Expense", { approval }));
await action({ action: "Schedule", amount: 200 });
await assert.rejects(db.query("select club_daily()"));
await db.exec(
  "reset role; update club_ops.billing set begins='2020-01-01'; set role service_role",
);
assert.equal((await db.query("select club_daily() as n")).rows[0].n, 3);
assert.equal((await db.query("select club_daily() as n")).rows[0].n, 0);
await login(admin);
await action({ action: "Create", kind: "Poll", detail: "Adopt this?" });
const issue = (await overview()).cases.find((c) => c.kind === "Poll").id;
await login(user, "aal1");
await action({ action: "Yes", id: issue });
await assert.rejects(action({ action: "No", id: issue }));
await action({ action: "Create", kind: "Welfare", detail: "Private request" });
await login(sec);
assert.ok(!(await overview()).cases.some((c) => c.kind === "Welfare"));
await post("Income", { imported: true });
await assert.rejects(post("Income", { imported: true }), /already been posted/);
const read = async (expr) =>
  (await db.query("select " + expr + " as x")).rows[0].x;
assert.equal(await read("portal_role()"), "Financial Secretary");
assert.equal(await read("club_totals()"), null);
await read("publish_totals(true)");
await db.exec("set role anon");
assert.deepEqual(Object.keys(await read("club_totals()")).sort(), [
  "cash",
  "invested",
  "outstanding",
  "published",
]);
await assert.rejects(read("club_roster()"));
await assert.rejects(read("club_birthdays()"));
await login(user);
assert.equal((await read("club_roster()")).length, 3);
assert.ok((await read("portal_topics()")).every((t) => t.kind !== "Welfare"));
assert.deepEqual(await read("club_birthdays()"), []);
assert.equal((await read("club_birthdays(true)"))[0].day, "02 Jan");
assert.deepEqual(await read("club_birthdays(false)"), []);
await assert.rejects(read("publish_totals(false)"));
await login(sec, "aal1");
await assert.rejects(read("publish_totals(false)"));
await login(sec);
await read("publish_totals(false)");
assert.equal(await read("club_totals()"), null);
await post("Close");
await assert.rejects(post("Income"), /closed/);
await db.exec(
  "reset role; update profiles set membership_status='Suspended' where role='member'",
);
await login(user);
await assert.rejects(db.query("select finance_read()"), /Active membership/);
console.log("Finance checks passed");
await db.close();
