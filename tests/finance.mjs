import { PGlite } from "@electric-sql/pglite";
import fs from "node:fs";
import assert from "node:assert/strict";
const db = new PGlite();
const [admin, sec, user] = Array.from({ length: 3 }, () => crypto.randomUUID());
await db.exec(`create role anon; create role authenticated;create publication supabase_realtime;create schema auth;
create function auth.uid() returns uuid language sql as $$select current_setting('app.id')::uuid$$;
create function auth.jwt() returns jsonb language sql as $$select jsonb_build_object('aal',current_setting('app.aal'))$$;
create table profiles(id uuid,full_name text, membership_number text, role text,membership_status text);
insert into profiles values ('${admin}','Admin','1','admin','Active'),('${sec}','Sec','2','member','Active'),('${user}','User','3','member','Active');
create function is_admin() returns boolean language sql as $$select auth.uid()='${admin}' and auth.jwt()->>'aal'='aal2'$$;`);
await db.exec(fs.readFileSync("supabase/finance.sql", "utf8"));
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
await assert.rejects(post("Income"), /Verify/);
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
await post("Close");
await assert.rejects(post("Income"), /closed/);
await db.exec(
  "reset role; update profiles set membership_status='Suspended' where role='member'",
);
await login(user);
await assert.rejects(db.query("select finance_read()"), /Active membership/);
console.log("Finance checks passed");
await db.close();
