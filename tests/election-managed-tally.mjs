import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import ts from "typescript";

function moduleUrl(path, substitute = (source) => source) {
  const source = substitute(readFileSync(path, "utf8"));
  const { outputText } = ts.transpileModule(source, { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ES2022 } });
  return "data:text/javascript;base64," + Buffer.from(outputText).toString("base64");
}

const ballotUrl = moduleUrl("src/app/dashboard/elections/ballot.ts");
const { seal } = await import(ballotUrl);
const { generateManagedElectionKey, countManagedElection } = await import(moduleUrl(
  "src/lib/server/election-key-custody.ts",
  source => source.replace("@/app/dashboard/elections/ballot", ballotUrl),
));

const db = new PGlite();
const uuid = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const creator = uuid(1), auditor = uuid(2), member = uuid(3);
let contest;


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
    create table ijc_vote.nominees(contest uuid,member uuid,label text,statement text,code uuid default gen_random_uuid());
    create table ijc_vote.envelopes(contest uuid,sealed text);
    create table ijc_vote.roster(contest uuid,member uuid,participated boolean default false);
  `);
  await db.exec(readFileSync(new URL("../supabase/migrations/20261221055430_managed_election_keys_and_tally_approvals.sql", import.meta.url), "utf8"));

  const { publicKey, privateKey } = await generateManagedElectionKey();
  const setup = {
    action: "create", text: "Fixture election", key: publicKey,
    starts: new Date(Date.now() + 600_000).toISOString(), ends: new Date(Date.now() + 1_200_000).toISOString(),
  };
  await db.query("insert into public.profiles(id,role,membership_status,full_name) select member,'member','Active','Fixture member' from unnest($1::uuid[]) member", [[creator, auditor, member]]);
  await session("authenticated", creator);
  await assert.rejects(db.query("select public.election_action($1)", [setup]), /Automatic election key setup is required/);
  await assert.rejects(db.query("select public.election_stage_managed_key($1,$2,$3)", [creator, publicKey, privateKey]), /permission denied/);
  await db.exec("reset role");
  const expired = await db.query("select vault.create_secret('expired fixture',null,null) as id");
  const expiredId = expired.rows[0].id;
  await db.query("insert into ijc_vote.managed_keys(public_key,owner,vault_secret,created_at) values('expired-test-key',$1,$2,now()-interval '16 minutes')", [creator, expiredId]);
  await session("service_role");
  await db.query("select public.election_stage_managed_key($1,$2,$3)", [creator, publicKey, privateKey]);
  await db.exec("reset role");
  const expiredKey = await db.query("select id from vault.secrets where id=$1", [expiredId]);
  assert.equal(expiredKey.rows.length, 0);
  await session("authenticated", creator, "aal1");
  await assert.rejects(db.query("select public.election_action($1)", [setup]), /Verified admin required/);
  await session("authenticated", creator);
  await db.query("select public.election_action($1)", [setup]);
  const listing = await db.query("select public.election_list() as state");
  assert.equal(listing.rows[0].state.elections[0].managedKey, true);
  assert.equal(JSON.stringify(listing.rows[0]).includes(privateKey), false);

  contest = listing.rows[0].state.elections[0].id;
  async function act(action, fields = {}) {
    await db.query("select public.election_action($1)", [{ action, id: contest, ...fields }]);
  }
  await session("authenticated", auditor);
  await act("stand", { text: "First candidate fixture" });
  await session("authenticated", member);
  await act("stand", { text: "Second candidate fixture" });
  await db.exec("reset role");
  const nominees = (await db.query("select code,member from ijc_vote.nominees where contest=$1", [contest])).rows;
  const nominee = nominees.find(row => row.member === auditor).code;
  const candidate = nominees.find(row => row.member === member).code;
  const tally = { [nominee]: 1, [candidate]: 2, invalid: 0, abstain: 0 };
  const altered = { ...tally, [nominee]: 2, [candidate]: 1 };
  await db.query("update ijc_vote.contests set starts=now()-interval '1 minute' where id=$1", [contest]);
  await session("authenticated", auditor);
  await act("vote", { sealed: await seal(publicKey, contest, nominee) });
  await assert.rejects(act("vote", { sealed: await seal(publicKey, contest, nominee) }), /Already voted/);
  await session("authenticated", member);
  await act("vote", { sealed: await seal(publicKey, contest, candidate) });
  await db.exec("reset role");
  await db.query("update ijc_vote.contests set ends=now()-interval '1 second' where id=$1", [contest]);
  await assert.rejects(approve(creator), /Tally unavailable/);
  await db.exec("reset role");
  await db.query("update ijc_vote.contests set ends=now()+interval '1 minute' where id=$1", [contest]);
  await session("authenticated", creator);
  await act("vote", { sealed: await seal(publicKey, contest, candidate) });
  await db.exec("reset role");
  await db.query("update ijc_vote.contests set ends=now()-interval '1 second' where id=$1", [contest]);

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
  assert.deepEqual(await countManagedElection(contest, tallyMaterial), tally);
  await assert.rejects(material(auditor), /Tally unavailable/);
  await attest(creator, tally);
  await session("authenticated", creator);
  await assert.rejects(submit(altered), /Run the automatic count/);
  await submit(tally);
  await assert.rejects(submit(tally), /Run the automatic count/);
  await session("service_role");
  const independentMaterial = (await material(auditor)).rows[0].material;
  await attest(auditor, await countManagedElection(contest, independentMaterial));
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
