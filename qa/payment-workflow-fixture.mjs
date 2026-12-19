import { PGlite } from '@electric-sql/pglite';
import fs from 'node:fs';
import http from 'node:http';
import { createHmac, randomBytes } from 'node:crypto';

const read=p=>fs.readFileSync("supabase/"+p,"utf8");
const db=new PGlite();
const [admin,sec,user,other]=Array.from({length:4},()=>crypto.randomUUID());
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

const fixturePassword = 'Local-Finance-Workflow-QA-Only';
const fixtureKey = randomBytes(32);
const accounts = [
  { id:user, email:'member@example.test', name:'Member', position:'Member', assurance:'aal1' },
  { id:sec, email:'reviewer@example.test', name:'Secretary', position:'Financial Secretary', assurance:'aal2' },
  { id:other, email:'other@example.test', name:'Other', position:'Member', assurance:'aal1' },
].map(account => {
  const b64 = value => Buffer.from(JSON.stringify(value)).toString('base64url');
  const epoch = Math.floor(Date.now()/1000);
  const unsigned = b64({alg:'HS256',typ:'JWT'}) + '.' +
    b64({sub:account.id,aud:'authenticated',role:'authenticated',aal:account.assurance,iat:epoch,exp:epoch+3600});
  return {
    ...account,
    bearer:unsigned + '.' + createHmac('sha256',fixtureKey).update(unsigned).digest('base64url'),
    authUser:{id:account.id,email:account.email,aud:'authenticated',role:'authenticated',
      app_metadata:{provider:'email'},user_metadata:{},created_at:new Date().toISOString(),factors:[]},
  };
});
const profile = a => ({
  id:a.id, full_name:a.name, role:'member', membership_status:'Active',
  club_position:a.position, membership_number:a.name,
});
const scalar = async (sql, values=[]) => (await db.query(sql, values)).rows[0]?.data ?? null;
let queue=Promise.resolve();
function serialized(run) {
  const result=queue.then(run);
  queue=result.catch(()=>{});
  return result;
}
const methods = {
  club_payment_list: () => scalar('select public.club_payment_list() as data'),
  club_payment_obligations: p => scalar('select public.club_payment_obligations($1) as data',[p.p_member]),
  club_payment_submit_obligations: p => scalar('select public.club_payment_submit_obligations($1,$2,$3,$4,$5,$6,$7) as data',
    [p.p_member,p.p_id,p.p_amount,p.p_day,p.p_reference,JSON.stringify(p.p_allocations),p.p_proof]),
  club_payment_decide: p => scalar('select public.club_payment_decide($1,$2,$3,$4) as data',
    [p.p_id,p.p_action,p.p_reason,p.p_existing]),
  finance_read: async () => ({...await scalar('select public.finance_read() as data'),mode:'official'}),
};
const server=http.createServer(async (request,response)=>{
  const url=new URL(request.url,'http://127.0.0.1');
  function respond(code,data) {
    response.writeHead(code,{'Content-Type':'application/json','Access-Control-Allow-Origin':'http://127.0.0.1:3000',
      'Access-Control-Allow-Methods':'GET, HEAD, POST, OPTIONS',
      'Access-Control-Allow-Headers':'authorization, apikey, content-type, accept, x-client-info, x-supabase-api-version, prefer, accept-profile, content-profile'});
    response.end(data===undefined?undefined:JSON.stringify(data));
  }
  if(request.method==='OPTIONS') return respond(204);
  if(url.pathname==='/_qa/state' && request.method==='GET') {
    const evidence=await serialized(async()=>{
      await root();
      const submission=(await db.query("select id,member,status,reviewer,ledger_token from public.club_payment_submissions where reference='qa-browser-payment-001'")).rows[0];
      const receipts=submission?.ledger_token?(await db.query("select seq,member,amount from public.finance_events where kind='Payment' and request_id=$1",[submission.ledger_token])).rows:[];
      await login(user,'aal1');
      const obligations=await methods.club_payment_obligations({p_member:user});
      return {submission,receipts,dues:obligations.find(o=>Number(o.seq)===dues), ids:{member:user, reviewer:sec}};
    });
    return respond(200,evidence);
  }
  let body='';
  if(request.method==='POST') for await(const chunk of request) body+=chunk;
  const p=body?JSON.parse(body):{};
  if(url.pathname==='/auth/v1/token' && request.method==='POST') {
    const a=accounts.find(x=>x.email===p.email);
    if(!a||p.password!==fixturePassword) return respond(400,{message:'Invalid local fixture credentials'});
    return respond(200,{access_token:a.bearer,token_type:'bearer',expires_in:3600,refresh_token:'local-fixture-refresh',user:a.authUser});
  }
  const a=accounts.find(x=>request.headers.authorization==='Bearer '+x.bearer);
  if(!a) return respond(401,{message:'Local fixture sign-in required'});
  if(url.pathname==='/auth/v1/user') return respond(200,a.authUser);
  const name=url.pathname.split('/').at(-1);
  if(url.pathname.includes('/rpc/')) {
    if(methods[name]) {
      try {
        const data=await serialized(async()=>{await login(a.id,a.assurance);return methods[name](p);});
        return respond(200,data);
      } catch(error) { return respond(400,{message:error.message}); }
    }
    if(name==='portal_role') return respond(200,a.position);
    if(name==='club_roster') return respond(200,accounts.map(x=>({id:x.id,name:x.name})));
    if(name==='club_overview') return respond(200,{cases:[],officers:{}});
    return respond(404,{message:'Outside isolated payment fixture'});
  }
  if(request.method!=='GET'&&request.method!=='HEAD') return respond(405,{message:'Outside isolated payment fixture'});
  if(name==='profiles'||name==='member_directory') {
    return respond(200,url.searchParams.has('id')?profile(a):accounts.map(profile));
  }
  return respond(200,[]);
});
server.listen(54321,'127.0.0.1');
