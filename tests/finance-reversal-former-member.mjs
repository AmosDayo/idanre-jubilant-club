import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";

const db = new PGlite();
const active = "00000000-0000-4000-8000-000000000001";
const former = "00000000-0000-4000-8000-000000000002";

try {
  await db.exec(`
    create schema club_ops;
    create table public.profiles(id uuid primary key);
    create table public.finance_events(seq bigint primary key, kind text, target bigint, member uuid, amount numeric, period date);
    create table public.notifications(
      user_id uuid references public.profiles(id) on delete cascade,
      type text, related_id uuid unique, title text, body text, href text
    );
    insert into public.profiles values ('${active}');
    insert into public.finance_events values
      (1, 'Dues', null, '${active}', 50000, '2026-12-01'),
      (2, 'Dues', null, '${former}', 50000, '2026-12-01');
  `);
  await db.exec(readFileSync(new URL("../supabase/migrations/20261220123408_allow_finance_reversal_for_former_members.sql", import.meta.url), "utf8"));
  await db.exec(`
    create trigger finance_notice after insert on public.finance_events
    for each row execute function club_ops.notify_finance_event();
    insert into public.finance_events values
      (3, 'Reverse', 1, null, 0, null),
      (4, 'Reverse', 2, null, 0, null);
  `);
  const { rows: reversals } = await db.query("select target from public.finance_events where kind='Reverse' order by target");
  const { rows: notices } = await db.query("select user_id, title from public.notifications");
  assert.deepEqual(reversals.map(row => Number(row.target)), [1, 2]);
  assert.deepEqual(notices, [{ user_id: active, title: "Financial transaction reversed" }]);
  console.log("Ledger reversal notices preserved for active profiles and skipped for former members.");
} finally {
  await db.close();
}
