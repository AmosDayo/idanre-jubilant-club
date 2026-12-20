import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";

const db = new PGlite();
const tester = "00000000-0000-4000-8000-000000000001";
const member = "00000000-0000-4000-8000-000000000002";
const admin = "00000000-0000-4000-8000-000000000003";
try {
  await db.exec(`
    create role anon;
    create role authenticated;
    create schema club_ops;
    create table public.profiles(id uuid primary key);
    create table public.finance_control(secretary uuid);
    create table public.finance_events(
      seq bigint primary key, created_at timestamptz, actor uuid, author text,
      kind text, member uuid, person text, note text, amount numeric, day date,
      period date, rate numeric, maturity date, target bigint, request_id uuid, line integer
    );
    create table club_ops.test_accounts(member uuid);
    create table club_ops.test_ledger_labels(seq bigint);
    insert into club_ops.test_accounts values ('${tester}');
    insert into public.finance_events(seq,kind,member,actor,amount,target) values
      (1,'Assign','${tester}','${admin}',0,null),
      (2,'Dues','${member}','${tester}',50000,null),
      (3,'Reverse',null,'${admin}',0,2),
      (4,'Dues','${member}','${tester}',50000,null),
      (5,'Reverse',null,'${tester}',0,4),
      (6,'Dues','${member}','${tester}',50000,null),
      (7,'Payment','${tester}','${tester}',50000,null);
  `);
  const sql=readFileSync(new URL("../supabase/migrations/20261220124505_preserve_finance_history_on_test_account_erasure.sql",import.meta.url),"utf8");
  await db.exec(sql);
  const retained = async () => (await db.query("select * from club_ops.test_cleanup_retained_finance($1)",[tester])).rows[0];
  assert.deepEqual(await retained(), { assignments: [1], reversed_dues: [2] });
  await db.query("insert into public.finance_control values ($1)",[tester]);
  assert.deepEqual(await retained(), { assignments: [], reversed_dues: [2] });
  await db.exec("delete from public.finance_control; insert into club_ops.retained_test_assignment_entries values (1); delete from club_ops.test_accounts; delete from public.finance_events where seq=7;");
  const {rows} = await db.query("select seq from club_ops.official_finance_events order by seq");
  assert.deepEqual(rows.map(row=>row.seq),[2,3,4,5,6]);
  assert.equal((await db.query("select count(*)::integer as n from public.finance_events where seq=1")).rows[0].n,1);
  assert.match(sql,/where member=target_id and not\(seq=any\(retained_assignments\)\)/);
  assert.match(sql,/where actor=target_id and not\(seq=any\(ids\)\) and not\(seq=any\(retained_assignments\)\) and not\(seq=any\(retained_dues\)\)/);
  console.log("Verified retained audit history and protection of unresolved external dues.");
} finally {
  await db.close();
}
