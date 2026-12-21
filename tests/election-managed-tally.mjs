import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";

const db = new PGlite();
const uuid = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const creator = uuid(1), auditor = uuid(2), member = uuid(3), contest = uuid(4);
const nominee = uuid(5), candidate = uuid(6);
const tally = { [nominee]: 1, [candidate]: 2, invalid: 0, abstain: 0 };
const altered = { ...tally, [nominee]: 2, [candidate]: 1 };

async function session(role, actor = "", aal = "aal2") {
  await db.exec("reset role");
  await db.query("select set_config('fixture.actor',$1,false),set_config('fixture.aal',$2,false)", [actor, aal]);
  await db.exec(`set role ${role}`);
}
async function approve(actor) {
  await session("authenticated", actor);
  const result = await db.query("select public.election_approve_managed_tally($1,true) as ready", [contest]);
  return result.rows[0].ready;
}
function submit(counts) {
  return db.query("select public.election_action($1)", [{ action: "count", id: contest, counts }]);
}
function material(actor) {
  return db.query("select public.election_managed_material($1,$2) as material", [contest, actor]);
}
function attest(actor, counts) {
  return db.query("select public.election_record_managed_tally($1,$2,$3)", [contest, actor, counts]);
}

try {
  await db.exec(`
    create role anon;
    create role authenticated;
    create role service_role;
    create schema auth;
    create schema ijc_vote;
    create schema club_ops;
    create schema vault;
    create table vault.secrets (id uuid primary key default gen_random_uuid(), secret text not null);
    create view vault.decrypted_secrets as select id,secret as decrypted_secret from vault.secrets;
    create function vault.create_secret(p_secret text,p_name text,p_description text) returns uuid
      language sql as 'insert into vault.secrets(secret) values(p_secret) returning id';
    create function auth.uid() returns uuid language sql stable
      as 'select nullif(current_setting(''fixture.actor'',true),'''')::uuid';
    create function auth.jwt() returns jsonb language sql stable
      as 'select jsonb_build_object(''aal'',current_setting(''fixture.aal'',true))';
    create function public.finance_allowed() returns boolean language sql stable
      as 'select auth.uid() is not null';
    create function public.is_admin() returns boolean language sql stable
      as 'select auth.uid() = ''${creator}''::uuid';
    create function club_ops.office() returns text language sql stable
      as 'select case when auth.uid() = ''${auditor}''::uuid then ''Auditor'' end';
    create function ijc_vote.reviewer() returns boolean language sql stable
      as 'select public.finance_allowed() and auth.jwt()->>''aal''=''aal2'' and
        (public.is_admin() or club_ops.office()=''Auditor'')';
    create table public.profiles (
      id uuid primary key, role text, membership_status text, full_name text, membership_number text
    );
    create table club_ops.role_catalog(name text, assignable boolean, permission_key text);
    create table club_ops.test_accounts(member uuid);
    create table ijc_vote.appointments(contest uuid, status text);
    create table ijc_vote.contests (
      id uuid primary key default gen_random_uuid(), title text, creator uuid,
      starts timestamptz, ends timestamptz, public_key text unique, office text, term_start date,
      cancelled text, proposed jsonb, published jsonb, verifier uuid, published_at timestamptz
    );
    create table ijc_vote.nominees(contest uuid,member uuid,label text,statement text,code uuid);
    create table ijc_vote.envelopes(contest uuid,sealed text);
    create table ijc_vote.roster(contest uuid,member uuid,participated boolean default false);
  `);
  await db.exec(readFileSync(new URL("../supabase/migrations/20261221055430_managed_election_keys_and_tally_approvals.sql", import.meta.url), "utf8"));

  const pair = await crypto.subtle.generateKey({
    name: "RSA-OAEP", hash: "SHA-256", modulusLength: 3072, publicExponent: new Uint8Array([1, 0, 1]),
  }, true, ["encrypt", "decrypt"]);
  const publicKey = Buffer.from(await crypto.subtle.exportKey("spki", pair.publicKey)).toString("base64");
  const setup = {
    action: "create", text: "Fixture election", key: publicKey,
    starts: new Date(Date.now() + 600_000).toISOString(), ends: new Date(Date.now() + 1_200_000).toISOString(),
  };
  await db.query("insert into public.profiles(id,role,membership_status) select member,'member','Active' from unnest($1::uuid[]) member", [[creator, auditor, member]]);
  await session("authenticated", creator);
  await assert.rejects(db.query("select public.election_action($1)", [setup]), /Automatic election key setup is required/);
  await assert.rejects(db.query("select public.election_stage_managed_key($1,$2,$3)", [creator, publicKey, "fixture-private-key"]), /permission denied/);
  await db.exec("reset role");
  const expired = await db.query("select vault.create_secret('expired fixture',null,null) as id");
  const expiredId = expired.rows[0].id;
  await db.query("insert into ijc_vote.managed_keys(public_key,owner,vault_secret,created_at) values('expired-test-key',$1,$2,now()-interval '16 minutes')", [creator, expiredId]);
  await session("service_role");
  await db.query("select public.election_stage_managed_key($1,$2,$3)", [creator, publicKey, "fixture-private-key"]);
  await db.exec("reset role");
  const expiredKey = await db.query("select id from vault.secrets where id=$1", [expiredId]);
  assert.equal(expiredKey.rows.length, 0);
  await session("authenticated", creator, "aal1");
  await assert.rejects(db.query("select public.election_action($1)", [setup]), /Verified admin required/);
  await session("authenticated", creator);
  await db.query("select public.election_action($1)", [setup]);
  const listing = await db.query("select public.election_list() as state");
  assert.equal(listing.rows[0].state.elections[0].managedKey, true);
  assert.equal(JSON.stringify(listing.rows[0]).includes("fixture-private-key"), false);

  await session("service_role");
  await assert.rejects(material(creator), /Tally unavailable/);
  await db.exec("reset role");
  await db.query("insert into ijc_vote.contests(id,creator,ends,public_key) values($1,$2,now()-interval '1 second','second-key')", [contest, creator]);
  await db.query("insert into ijc_vote.managed_keys(public_key,owner,contest,vault_secret) values('second-key',$1,$2,vault.create_secret('fixture-count-key',null,null))", [creator, contest]);
  await db.query("insert into ijc_vote.envelopes select $1,generate_series::text from generate_series(1,3)", [contest]);
  await db.query("insert into ijc_vote.nominees(contest,code) values ($1,$2),($1,$3)", [contest, nominee, candidate]);

  await session("authenticated", member);
  await assert.rejects(db.query("select public.election_approve_managed_tally($1,true)", [contest]), /Verified reviewer required/);
  await session("authenticated", auditor, "aal1");
  await assert.rejects(db.query("select public.election_approve_managed_tally($1,true)", [contest]), /Verified reviewer required/);
  assert.equal(await approve(creator), false);
  assert.equal(await approve(creator), false);
  await assert.rejects(db.query("select public.election_envelopes($1)", [contest]), /automatic tallying/);
  await assert.rejects(material(creator), /permission denied/);
  await session("service_role");
  await assert.rejects(material(creator), /Tally unavailable/);
  assert.equal(await approve(auditor), false);
  await session("service_role");
  const tallyMaterial = (await material(creator)).rows[0].material;
  assert.equal(tallyMaterial.envelopes.length, 3);
  assert.equal(tallyMaterial.privateKey, "fixture-count-key");
  await assert.rejects(material(auditor), /Tally unavailable/);
  await attest(creator, tally);
  await session("authenticated", creator);
  await assert.rejects(submit(altered), /Run the automatic count/);
  await submit(tally);
  await assert.rejects(submit(tally), /Run the automatic count/);
  await session("service_role");
  await material(auditor);
  await attest(auditor, tally);
  await session("authenticated", auditor);
  await submit(tally);
  await session("service_role");
  await assert.rejects(material(auditor), /Tally unavailable/);
  await db.exec("reset role");
  const published = await db.query("select published,verifier from ijc_vote.contests where id=$1", [contest]);
  assert.deepEqual(published.rows[0], { published: tally, verifier: auditor });
  const legacy = uuid(7);
  await db.query("insert into ijc_vote.contests(id,creator,ends,public_key) values($1,$2,now()-interval '1 second','legacy-key')", [legacy, creator]);
  await db.query("insert into ijc_vote.envelopes select $1,generate_series::text from generate_series(1,3)", [legacy]);
  await session("authenticated", creator);
  const legacyBallots = await db.query("select public.election_envelopes($1) as ballots", [legacy]);
  assert.equal(legacyBallots.rows[0].ballots.length, 3);
  console.log("Managed election setup, key isolation, two-reviewer publication and legacy compatibility passed.");
} finally {
  await db.close();
}
