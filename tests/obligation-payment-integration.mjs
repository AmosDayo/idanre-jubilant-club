import { PGlite } from "@electric-sql/pglite";
import assert from "node:assert/strict";
import fs from "node:fs";
const read=p=>fs.readFileSync("supabase/"+p,"utf8");
const db=new PGlite();
const [admin,sec,user,other]=Array.from({length:4},()=>crypto.randomUUID());
try {
await db.exec("create role anon; create role authenticated; create publication supabase_realtime; create schema auth; create schema club_ops; create schema storage;");
await db.exec("create function auth.uid() returns uuid language sql as $$select nullif(current_setting('app.id',true),'')::uuid$$; create function auth.jwt() returns jsonb language sql as $$select jsonb_build_object('aal',current_setting('app.aal',true))$$; create table profiles(id uuid primary key,full_name text,membership_number text,role text,membership_status text);");
for(const [id,name,role] of [[admin,"Admin","admin"],[sec,"Secretary","member"],[user,"Member","member"],[other,"Other","member"]]) await db.query("insert into profiles values($1,$2,$2,$3,'Active')",[id,name,role]);
await db.exec("create function public.is_admin() returns boolean language sql security definer as $$select auth.uid()='"+admin+"'::uuid and auth.jwt()->>'aal'='aal2'$$; create function club_ops.permission_key() returns text language sql as $$select case when auth.uid()='"+sec+"'::uuid then 'finance' else 'member' end$$;");
await db.exec(read("finance.sql"));
await db.exec("create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]); create table storage.objects(bucket_id text,name text); alter table storage.objects enable row level security; create function storage.foldername(text) returns text[] language sql as $$select string_to_array($1,'/')$$; create table public.notifications(user_id uuid,type text,related_id uuid,title text,body text,href text,unique(user_id,type,related_id)); create table club_ops.history(actor uuid,action text,subject text); create table club_ops.test_accounts(member uuid primary key); create view club_ops.official_finance_events as select * from public.finance_events e where not exists(select 1 from club_ops.test_accounts t where t.member=e.member);");
await db.exec(read("payment_submissions.sql"));
const independent=read("finance_notifications_and_independent_officer_submissions.sql");
await db.exec(independent.slice(0,independent.indexOf("CREATE OR REPLACE FUNCTION public.club_daily")));
await db.exec("create table club_ops.refunds(id uuid primary key default gen_random_uuid(),receipt bigint references finance_events(seq),amount numeric,reason text,requester uuid,bank_reference text,status text default 'Pending',reviewer uuid,reviewed_at timestamptz,requested_at timestamptz default now(),refund_day date,posted_by uuid,posted_at timestamptz,ledger_seq bigint);");
const refunds=read("refund_auto_completion.sql");
await db.exec(refunds.slice(0,refunds.indexOf("CREATE OR REPLACE FUNCTION club_ops.finance_post")));
await db.exec("grant execute on function public.club_refunds(text,jsonb) to authenticated;");
// Run the actual allocation migration, rather than matching its text.
await db.exec(read("obligation_payment_allocations.sql"));
const login=async(id,aal="aal2")=>{await db.exec("reset role; set role authenticated; set app.id='"+id+"'; set app.aal='"+aal+"';");};
const root=()=>db.exec("reset role");
const post=(items)=>db.query("select public.finance_post($1,$2)",[JSON.stringify(items),crypto.randomUUID()]);
const period="2025-01-01", charge=(kind,amount,note,member=user)=>({kind,amount,note,member,period,day:period});
await login(admin);await post([{kind:"Assign",member:sec,day:period,note:"Assign secretary"}]);
await login(sec);await post([charge("Dues",100,"Monthly dues"),charge("Levy",200,"Project levy"),charge("Dues",100,"Other dues",other)]);
await root();
const charges=(await db.query("select seq,kind,member from finance_events where kind in ('Dues','Levy') order by seq")).rows;
const dues=Number(charges[0].seq), levy=Number(charges[1].seq), foreign=Number(charges[2].seq);
const allocation=(obligation_seq,amount)=>({obligation_seq,amount,period});
const submit=(id,ref,alloc,day="2025-01-02",member=user)=>db.query("select public.club_payment_submit_obligations($1,$2,$3,$4,$5,$6,null)",[member,id,alloc.reduce((n,x)=>n+x.amount,0),day,ref,JSON.stringify(alloc)]);
const decide=(id)=>db.query("select public.club_payment_decide($1,'Approved','Bank verified',null)",[id]);
const balances=async()=>{const r=await db.query("select public.club_payment_obligations($1) as data",[user]);return r.rows[0].data;};
const one=(rows,id)=>rows.find(x=>Number(x.seq)===id);
await login(user,"aal1");
await assert.rejects(db.query("select public.club_payment_obligations($1)",[other]),/Verified finance officer/);
await assert.rejects(submit(crypto.randomUUID(),"foreign",[allocation(foreign,10)]),/no rows|query returned/i);
await assert.rejects(submit(crypto.randomUUID(),"overpay",[allocation(dues,101)]),/outstanding obligation/);
await assert.rejects(submit(crypto.randomUUID(),"duplicate charge",[allocation(dues,10),allocation(dues,10)]),/unique/);
await assert.rejects(db.query("select * from club_ops.payment_allocations"),/permission/);
const first=crypto.randomUUID(), second=crypto.randomUUID(), competing=crypto.randomUUID();
await submit(first,"bank-first",[allocation(dues,40),allocation(levy,120)]);
await assert.rejects(submit(crypto.randomUUID(),"bank-first",[allocation(dues,10)]),/unique|duplicate/i);
await submit(second,"bank-second",[allocation(dues,60)],"2025-01-03");
await submit(competing,"bank-competing",[allocation(dues,60)],"2025-01-04");
assert.equal(Number(one(await balances(),dues).paid),0,"pending does not settle dues");
await assert.rejects(decide(first),/Verified Financial Secretary/);
await login(sec);await decide(first);
let b=await balances();assert.equal(Number(one(b,dues).paid),40);assert.equal(Number(one(b,levy).paid),120);
await decide(second);
await assert.rejects(decide(competing),/outstanding obligation/);
await assert.rejects(decide(first),/already reviewed/);
b=await balances();assert.equal(Number(one(b,dues).paid),100);assert.equal(Number(one(b,dues).available),0);
await assert.rejects(post([{kind:"Reverse",target:dues,day:period,note:"Reverse settled charge"}]),/allocated payments/);
await root();
const receipt=Number((await db.query("select payment_seq from club_ops.payment_allocations where obligation_seq=$1",[levy])).rows[0].payment_seq);
await login(admin);
const refund=amount=>db.query("select public.club_refunds('request_approve',$1)",[JSON.stringify({receipt,amount,reason:"Verified bank refund"})]);
await refund(20);b=await balances();assert.equal(Number(one(b,levy).paid),100);assert.equal(Number(one(b,levy).available),100);
await refund(100);b=await balances();assert.equal(Number(one(b,levy).paid),0);assert.equal(Number(one(b,levy).available),200);
await assert.rejects(refund(1),/Invalid refund amount/);
await login(sec);await post([charge("Payment",50,"Historical payment")]);
b=await balances();assert.equal(Number(one(b,levy).legacy_unallocated),50);assert.equal(Number(one(b,levy).available),150);
await root();await db.query("insert into club_ops.test_accounts values($1)",[other]);
assert.equal(Number((await db.query("select count(*) as n from club_ops.official_finance_events where member=$1",[other])).rows[0].n),0);
await login(other,"aal1");const own=(await db.query("select public.club_payment_obligations($1) as data",[other])).rows[0].data;assert.equal(own.length,1);
await root();
assert.equal(Number((await db.query("select count(*) as n from club_ops.payment_allocations")).rows[0].n),3);
console.log("Obligation migration, allocation approval, competing submissions, duplicate references, partial/full refunds, legacy balances and member isolation passed");
// Billing uses the real posting wrapper, with the existing ledger and payment fixtures.
await db.exec(`
  create role service_role;
  alter table profiles add column join_date date not null default '2024-01-01';
  create table club_ops.cases(id uuid, kind text, stage text, author uuid, first_review uuid, final_review uuid, amount numeric, day date, detail text);
  create table public.contributions(id uuid, status text, date date, created_at timestamptz, user_id uuid, amount numeric);
  create table club_ops.billing(id boolean);
  create table club_ops.imports(digest text primary key, actor uuid);
  create table club_ops.legacy(id uuid, token uuid);
`);
const financeWrapper = read("admin_operational_permissions.sql");
await db.exec(financeWrapper.slice(
  financeWrapper.indexOf("CREATE OR REPLACE FUNCTION club_ops.finance_post"),
  financeWrapper.indexOf("CREATE OR REPLACE FUNCTION public.club_payment_can_review")
));
const delivery = read("delivery_integrations.sql");
await db.exec(delivery.slice(0, delivery.indexOf("create table if not exists public.club_push_subscriptions")));
await db.exec(read("migrations/20261228110000_billing_workspace.sql"));

const billing = async (month = period) => (await db.query("select public.club_billing_read($1) as data", [month])).rows[0].data;
const correct = (seq, token = crypto.randomUUID()) => db.query(
  "select public.club_billing_correct($1,125,'Amended dues','Committee approved correction',$2)", [seq, token]
);
const feb = "2025-02-01";
const assign = (recipients, token = crypto.randomUUID(), kind = "Dues") => db.query(
  "select public.club_billing_assign($1,$1,$2,100,'February charge',$3,false,$4)",
  [feb, kind, recipients, token]
);
await login(user);
await assert.rejects(billing(), /Verified finance officer/);
await assert.rejects(assign([user]), /Verified finance officer/);
await login(sec, "aal1");
await assert.rejects(correct(dues), /Verified finance officer/);
await login(sec);
const january = await billing();
assert.equal(january.charges.length, 2, "test member activity stays outside official billing");
assert.deepEqual([january.billed, january.collected, january.outstanding], [300, 150, 150]);
assert.equal(january.charges.find(row => Number(row.seq) === dues).pending, true);
await assert.rejects(correct(dues), /pending payment/);
await assert.rejects(correct(levy), /recorded payment/);
await assert.rejects(assign([other]), /eligible member list/);

const assignmentToken = crypto.randomUUID();
await assign([user, sec], assignmentToken);
await assign([user, sec], assignmentToken);
await assert.rejects(assign([user]), /already charged/);
const february = await billing(feb);
assert.deepEqual([february.charges.length, february.billed, february.collected], [2, 200, 0]);
const original = february.charges.find(row => row.member === user);
const correctionToken = crypto.randomUUID();
await correct(original.seq, correctionToken);
await correct(original.seq, correctionToken);
await assert.rejects(correct(original.seq), /already corrected/);
const corrected = await billing(feb);
assert.equal(corrected.billed, 225);
const replacement = corrected.charges.find(row => row.member === user);
assert.equal(replacement.day, original.day);
assert.equal(replacement.note, "Amended dues");
await root();
const history = (await db.query("select kind, target, note from finance_events where request_id=$1 order by line", [correctionToken])).rows;
assert.deepEqual(history.map(event => event.kind), ["Reverse", "Dues"]);
assert.equal(Number(history[0].target), Number(original.seq));
assert.equal(history[0].note, "Committee approved correction");

const reserve = (seq, amount) => {
  const id = crypto.randomUUID();
  return db.query("insert into public.club_gateway_payments(id,member,reference,obligation_seq,period,amount_kobo) values($1,$2,$3,$4,$5,$6)",
    [id, user, "ijc-" + id, seq, feb, amount]);
};
await assert.rejects(reserve(original.seq, 10000), /outstanding charge changed/);
await reserve(replacement.seq, 12500);
await login(sec);
await assert.rejects(correct(replacement.seq), /pending payment/);
await post([{ kind: "Close", day: "2025-02-28", note: "Close February" }]);
assert.ok((await billing(feb)).charges.every(row => row.closed));
await assert.rejects(correct(corrected.charges.find(row => row.member === sec).seq), /closed accounting period/);
console.log("Billing assignment, role checks, audit history, correction retries, paid and pending safeguards, checkout reservations and closed periods passed");

}finally{await db.close();}
