import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";

const db = new PGlite();
const primary = "00000000-0000-4000-8000-000000000001";
const eligible = "00000000-0000-4000-8000-000000000002";
const admin = "00000000-0000-4000-8000-000000000003";
try {
  await db.exec(`
    create table public.profiles(id uuid primary key, role text, membership_status text);
    create table public.notifications(
      user_id uuid references public.profiles(id), type text, related_id uuid, title text, body text, href text,
      unique(user_id, type, related_id)
    );
    ${readFileSync("supabase/migrations/20261220184250_remind_approved_members_to_update_profile.sql", "utf8")}
    create trigger club_membership_welcome after update of membership_status on public.profiles
      for each row execute function public.club_membership_notice();
  `);
  await db.query("insert into public.profiles values ($1, 'member', 'Pending'), ($2, 'member', 'Pending'), ($3, 'admin', 'Pending')", [primary, eligible, admin]);
  assert.equal((await db.query("select * from public.notifications")).rows.length, 0);

  await db.query("update public.profiles set membership_status = 'Active' where id in ($1, $2)", [primary, admin]);
  await db.query("update public.profiles set membership_status = 'Dues Paid' where id = $1", [eligible]);
  await db.query("update public.profiles set membership_status = 'Pending' where id = $1", [primary]);
  await db.query("update public.profiles set membership_status = 'Active' where id = $1", [primary]);

  const { rows } = await db.query("select user_id, title, href from public.notifications order by user_id");
  assert.deepEqual(rows, [primary, eligible].map(user_id => ({
    user_id,
    title: "Welcome! Please update your profile",
    href: "/dashboard/settings",
  })));
  console.log("Membership activation creates one profile reminder per newly approved member");
} finally {
  await db.close();
}
