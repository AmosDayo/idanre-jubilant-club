import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";

const database = new PGlite();
const admin = "00000000-0000-4000-8000-000000000001";
const testMember = "00000000-0000-4000-8000-000000000002";
const officialMember = "00000000-0000-4000-8000-000000000003";

try {
  await database.exec(`
    create role anon;
    create role authenticated;
    create schema auth;
    create schema club_ops;
    create function auth.uid() returns uuid language sql as
      'select nullif(current_setting(''club.actor_fixture'', true), '''')::uuid';
    create function auth.jwt() returns jsonb language sql as
      'select jsonb_build_object(''aal'', current_setting(''club.aal_fixture'', true))';
    create table public.profiles(id uuid primary key, full_name text, role text);
    create function public.is_admin() returns boolean language sql as
      'select exists(select 1 from public.profiles where id=auth.uid() and role=''admin'')';
    create table club_ops.test_accounts (
      member uuid primary key references public.profiles(id),
      expires_at timestamptz,
      paused_seconds bigint,
      warned_expiry timestamptz,
      last_error text
    );
    create table public.admin_audit_log(
      actor_id uuid, actor_name text, action text, entity_type text,
      entity_id uuid, entity_label text, changed_fields text[]
    );
    insert into public.profiles values
      ('${admin}', 'QA admin', 'admin'),
      ('${testMember}', 'QA test member', 'member'),
      ('${officialMember}', 'QA official member', 'member');
    insert into club_ops.test_accounts(member, expires_at, warned_expiry)
    values ('${testMember}', clock_timestamp() + interval '5 days', now());
  `);
  await database.exec(readFileSync(new URL("../supabase/migrations/20261220055352_reschedule_test_account_expiry.sql", import.meta.url), "utf8"));
  const actor = async (id, level) => {
    await database.query("select set_config('club.actor_fixture',$1,false), set_config('club.aal_fixture',$2,false)", [id, level]);
  };
  const reschedule = async (id, minutes) => (await database.query(
    "select public.club_reschedule_test_expiry($1,$2) as account", [id, minutes]
  )).rows[0].account;
  const remaining = async () => (await database.query(
    "select extract(epoch from (expires_at-clock_timestamp())) as seconds, warned_expiry from club_ops.test_accounts where member=$1", [testMember]
  )).rows[0];
  const expectDuration = async seconds => {
    const current = await remaining();
    assert.ok(Number(current.seconds) <= seconds && Number(current.seconds) > seconds - 5);
    assert.equal(current.warned_expiry, null);
  };

  await actor(admin, "aal2");
  await reschedule(testMember, 1440);
  await expectDuration(86400);
  await reschedule(testMember, 3);
  await expectDuration(180);

  await database.query("update club_ops.test_accounts set expires_at=null, paused_seconds=3600 where member=$1", [testMember]);
  const paused = await reschedule(testMember, 2);
  assert.equal(paused.expires_at, null);
  assert.equal(paused.paused_seconds, 120);

  await assert.rejects(reschedule(officialMember, 1), /No eligible Test account/);
  await assert.rejects(reschedule(admin, 1), /Choose another Test account/);
  await assert.rejects(reschedule(testMember, 0), /between one minute and 365 days/);
  await actor(admin, "aal1");
  await assert.rejects(reschedule(testMember, 2), /Verified administrator required/);
  await actor(officialMember, "aal2");
  await assert.rejects(reschedule(testMember, 2), /Verified administrator required/);

  const privileges = await database.query(`select
    has_function_privilege('anon', 'public.club_reschedule_test_expiry(uuid,integer)', 'execute') as anonymous,
    has_function_privilege('authenticated', 'public.club_reschedule_test_expiry(uuid,integer)', 'execute') as authenticated`);
  assert.deepEqual(privileges.rows[0], { anonymous: false, authenticated: true });
  assert.equal((await database.query("select count(*)::integer as total from public.admin_audit_log")).rows[0].total, 3);
  console.log("Test expiry regression passed for shorter deadlines, paused accounts, audit and administrator authorization.");
} finally {
  await database.close();
}
