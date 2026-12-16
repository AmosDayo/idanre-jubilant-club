import { PGlite } from "@electric-sql/pglite";
import fs from "node:fs";
import assert from "node:assert/strict";
const db = new PGlite();
const [admin, sec, user, suspendedAdmin] = Array.from({ length: 4 }, () =>
  crypto.randomUUID(),
);
await db.exec(`create role anon;create role service_role; create role authenticated;create publication supabase_realtime;create schema auth;
create function auth.uid() returns uuid language sql as $$select current_setting('app.id')::uuid$$;
create function auth.jwt() returns jsonb language sql as $$select jsonb_build_object('aal',current_setting('app.aal'))$$;
create table profiles(id uuid primary key,full_name text, membership_number text, role text,membership_status text);
insert into profiles values ('${admin}','Admin','1','admin','Active'),('${sec}','Sec','2','member','Active'),('${user}','User','3','member','Active'),('${suspendedAdmin}','Suspended Admin','4','admin','Suspended');
create function is_admin() returns boolean language sql as $$select auth.uid()='${admin}' and auth.jwt()->>'aal'='aal2'$$;`);
await db.exec(
  fs
    .readFileSync("supabase/finance.sql", "utf8")
    .replaceAll(" where singleton is true;", ";"),
);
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
await db.exec(
  fs
    .readFileSync("supabase/operations.sql", "utf8")
    .replaceAll(" where singleton is true;", ";"),
);
await db.exec(fs.readFileSync("supabase/office_roles.sql", "utf8"));
await db.exec(
  fs.readFileSync("supabase/admin_officer_role_assignments.sql", "utf8"),
);
await db.exec(
  fs.readFileSync("supabase/financial_secretary_office_transfer.sql", "utf8"),
);
await db.exec(
  "alter table profiles add column date_of_birth date default '1990-01-02'",
);
await db.exec(fs.readFileSync("supabase/portal.sql", "utf8"));
await db.exec(fs.readFileSync("supabase/secure_officer_permissions.sql", "utf8"));
await db.exec(`alter table profiles add column avatar_url text default 'secret',add column bio text,add column occupation text,add column share_avatar boolean default false,add column share_bio boolean default false,add column share_occupation boolean default false,add column share_join_date boolean default false,add column share_progress boolean default false,add column share_financial_activity boolean default false;
alter table member_progress add column id uuid default gen_random_uuid(),add column member_id uuid,add column title text,add column occurred_on date;
insert into member_progress(entry_type,member_id,title,occurred_on) values('project','${user}','School','2025-01-01');
create table events(id uuid default gen_random_uuid(),title text,event_date timestamptz,cancelled_at timestamptz);
create table event_attendance(member_id uuid,event_id uuid);
insert into events(title,event_date) values('AGM','2025-01-01');
insert into event_attendance select '${user}',id from events;`);
await db.exec(fs.readFileSync("supabase/transparency.sql", "utf8"));
// Simulate an existing installation and verify that a repeat upgrade is safe.
const upgrade = fs.readFileSync("supabase/scoped_control_updates.sql", "utf8");
await db.exec(upgrade);
await db.exec(upgrade);
const controls = (
  await db.query(`select prosrc from pg_proc where oid in
 ('club_ops.finance_post(jsonb,uuid)'::regprocedure,'public.club_action(jsonb)'::regprocedure,'public.club_daily()'::regprocedure)`)
).rows.flatMap(
  (r) => r.prosrc.match(/update public\.finance_control set [^;]+;/gi) || [],
);
assert.equal(controls.length, 6);
assert(controls.every((s) => s.includes("where singleton is true")));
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
const currentOffice = async (id) =>
  (
    await db.query("select accountability() as report")
  ).rows[0].report.members.find((m) => m.id === id).office;
const role = async () =>
  (await db.query("select portal_role() as role")).rows[0].role;
await login(admin);
const managedRoles = (await db.query("select club_role_list() as roles")).rows[0]
  .roles;
for (const required of [
  "Member",
  "President",
  "Vice President",
  "Immediate Past President",
  "Secretary",
  "Financial Secretary",
  "Social/ Welfare Director",
  "PRO",
  "Chief Whip",
])
  assert.ok(managedRoles.includes(required), `Missing role: ${required}`);
assert.ok(!managedRoles.includes("General Secretary")&&!managedRoles.includes("Welfare Officer"));
await assert.rejects(db.query("select club_role_add($1)", ["General Secretary"]));
await assert.rejects(db.query("select club_role_add($1)", ["Welfare Officer"]));
await db.query("select club_role_add($1)", ["Events Coordinator"]);
assert.ok(
  (await db.query("select club_role_list() as roles")).rows[0].roles.includes(
    "Events Coordinator",
  ),
);
await assert.rejects(db.query("select club_role_add($1)", ["events coordinator"]));
await login(user);
await assert.rejects(db.query("select club_role_add($1)", ["Unauthorized role"]));
await login(admin);
await db.query("select club_role_assign($1,$2)", ["Events Coordinator", admin]);
await db.exec("reset role");
assert.equal(
  (
    await db.query("select office from club_ops.officers where person=$1", [
      admin,
    ])
  ).rows[0].office,
  "Events Coordinator",
);
await login(admin);
assert.equal(await role(), "Admin");
await db.query("select club_role_assign($1,$2)", ["Events Coordinator", null]);
await assert.rejects(
  db.query("select club_role_assign($1,$2)", [
    "Events Coordinator",
    suspendedAdmin,
  ]),
  /Choose an active member/,
);
await db.query("select club_role_assign($1,$2)", ["Events Coordinator", pres]);
assert.equal(await currentOffice(pres), "Events Coordinator");
await login(pres);
assert.equal((await overview()).role, "Events Coordinator");
await assert.rejects(
  action({ action: "Create", kind: "Meeting", detail: "Not permitted" }),
);
await login(admin);
await db.query("select club_role_assign($1,$2)", ["Events Coordinator", null]);
await assert.rejects(db.query("select club_role_assign($1,$2)", ["Member", pres]));
for (const kind of [
  "President",
  "Treasurer",
  "Secretary",
  "Social/ Welfare Director",
  "Auditor",
]) {
  await login(admin);
  await action({ action: "Office", kind, person: pres });
  await login(pres, "aal1");
  assert.equal(await role(), kind);
  assert.equal((await overview()).verified, false);
  await assert.rejects(
    action({ action: "Create", kind: "Meeting", detail: "Meeting test" }),
  );
  await login(pres);
  assert.equal((await overview()).role, kind);
  assert.equal(await currentOffice(pres), kind);
  await assert.rejects(post("Income"), /Secretary/);
  await assert.rejects(
    action({ action: "Office", kind: "President", person: user }),
  );
  if (["Secretary", "President"].includes(kind)) {
    await action({ action: "Create", kind: "Meeting", detail: "Meeting test" });
    const meeting = (await overview()).cases.find(
      (c) => c.kind === "Meeting" && c.stage === "Open",
    );
    await action({
      action: "Resolve",
      id: meeting.id,
      detail: "Minutes approved",
    });
  }
  if (kind === "Auditor") assert.ok((await overview()).history.length);
  if (["Social/ Welfare Director"].includes(kind)) {
    await login(user);
    await action({
      action: "Create",
      kind: "Welfare",
      detail: "Review request",
    });
    await login(pres, "aal1");
    assert.ok(!(await overview()).cases.some((c) => c.kind === "Welfare"));
    await login(pres);
    const item = (await overview()).cases.find((c) => c.kind === "Welfare");
    await action({ action: "Resolve", id: item.id, detail: "Resolved" });
  }
  await login(admin);
  await action({ action: "Office", kind, person: "" });
  await login(pres);
  assert.equal(await role(), "Member");
  assert.equal(await currentOffice(pres), null);
  assert.equal((await overview()).history.length, 0);
  await assert.rejects(
    action({ action: "Create", kind: "Meeting", detail: "Meeting test" }),
  );
}
await login(admin);
await db.query(
  "select record_distinction($1,'Leadership','President','2025-02-01')",
  [pres],
);
assert.equal(await currentOffice(pres), null);
await action({ action: "Office", kind: "President", person: pres });
assert.equal(await currentOffice(pres), "President");
await post("Assign", { member: pres });
assert.equal(await currentOffice(pres), "Financial Secretary");
await post("Assign", { member: "" });
assert.equal(await currentOffice(pres), null);
await action({ action: "Office", kind: "President", person: "" });
assert.equal(await currentOffice(pres), null);
await post("Assign", { member: sec });
assert.equal(await currentOffice(sec), "Financial Secretary");
await action({ action: "Office", kind: "President", person: sec });
assert.equal(await currentOffice(sec), "President");
await post("Assign", { member: "" });
await login(sec);
assert.equal(await role(), "President");
await assert.rejects(post("Income"), /Secretary/);
await login(admin);
await action({ action: "Office", kind: "President", person: "" });
assert.equal(await currentOffice(sec), null);
await post("Assign", { member: admin });
assert.equal(await role(), "Financial Secretary");
await post("Income");
await db.query("select club_role_assign($1,$2)",["President",admin]);
assert.equal(await role(),"Admin");
await assert.rejects(post("Income"), /Secretary/);
await assert.rejects(post("Assign",{member:suspendedAdmin}));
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
const posted = (await db.query("select finance_read() as data")).rows[0].data
  .events;
await assert.rejects(
  post("Reverse", { target: posted.find((e) => e.kind === "Dues").seq }),
  /overpayment/,
);
await post("Reverse", { target: posted.find((e) => e.kind === "Payment").seq });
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
const approval = (await overview()).cases.find((c) => c.kind === "Expense").id;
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
await assert.rejects(read("accountability()"));
await assert.rejects(db.query("select * from member_directory"));
await login(admin);
await read(`record_distinction('${user}','Award','Service','2025-02-01')`);
await login(pres, "aal1");
await assert.rejects(
  read(`record_distinction('${user}','Award','Other','2025-02-01')`),
);
const person = (await read("accountability()")).members.find(
  (m) => m.id === user,
);
assert.equal(person.archive, 0);
assert.equal(person.attended.length, 1);
assert.equal(person.projects, 1);
assert.equal(person.records.length, 1);
assert.equal((await read("accountability(2023)")).events.length, 0);
const dir = (
  await db.query(`select * from member_directory where id='${user}'`)
).rows[0];
assert.equal(dir.avatar_url, null);
assert.ok(dir.join_date);
assert.equal(Number(dir.recorded_payment), 50);
assert.equal(
  (await db.query("select * from member_shared_progress")).rows.length,
  1,
);
assert.equal(
  (await db.query("select * from member_shared_contributions")).rows.length,
  1,
);
await db.exec("set role anon");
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
await assert.rejects(read("accountability()"));
for (const view of [
  "member_directory",
  "member_shared_progress",
  "member_shared_contributions",
])
  assert.equal((await db.query("select * from " + view)).rows.length, 0);
console.log("Finance and transparency checks passed");
await db.close();
