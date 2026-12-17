import assert from "node:assert/strict";
import fs from "node:fs";
import ts from "typescript";
const code=ts.transpileModule(fs.readFileSync(new URL("../src/app/dashboard/finance/ledger.ts",import.meta.url),"utf8"),{compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022}}).outputText;
const {verifiedSnapshot,ledger,cashMovement,position,showReportingMode}=await import("data:text/javascript;base64,"+Buffer.from(code).toString("base64"));
const snapshot=(mode,events=[])=>({mode,events,people:[],me:"admin",admin:true,verified:true,secretary:null,closed:null});
const entry=(seq,kind,amount,extra={})=>({seq,kind,amount,day:"2026-01-01",created_at:"2026-01-01T00:00:00Z",author:"admin",member:null,person:null,note:"fixture",period:null,target:null,rate:null,maturity:null,...extra});
const official= snapshot("official",[entry(1,"Dues",50000,{member:"real",person:"Real member",period:"2026-01-01"})]);
const test=snapshot("test",[entry(2,"Income",100),entry(3,"Payment",50,{member:"test",person:"Test member",period:"2026-01-01"}),entry(4,"Refund",20,{target:3,member:"test",person:"Test member",period:"2026-01-01"}),entry(5,"Investment",30,{rate:10,maturity:"2027-01-01"}),entry(6,"Interest",5,{target:5}),entry(7,"Redemption",10,{target:5})]);
for(const [a,b] of [[snapshot("official"),test],[official,snapshot("test")],[official,test],[snapshot("official"),snapshot("test")]]){
 for(const s of [a,b]){
  assert.equal(verifiedSnapshot(s,s.mode),s);
  const m=ledger(s),p=position(s,"2026","","2026-12-17");
  assert.equal(m.live.length,s.events.length);
  if(!s.events.length){assert.deepEqual(cashMovement(m.live),{inflows:0,outflows:0,net:0});assert.equal(p.cashBalance,0);assert.equal(p.outstanding,0);assert.equal(p.rows.length,0);assert.equal(p.active.length,0);}
 }
 assert.throws(()=>verifiedSnapshot(a,"test"));assert.throws(()=>verifiedSnapshot(b,"official"));
 assert.equal(a.events.some(x=>b.events.some(y=>x.seq===y.seq)),false);
}
assert.deepEqual(cashMovement(ledger(official).live),{inflows:0,outflows:0,net:0});
assert.equal(position(official,"2026","","2026-12-17").outstanding,5000000);
assert.deepEqual(cashMovement(ledger(test).live),{inflows:16500,outflows:5000,net:11500});
assert.equal(ledger(test).loans[0].balance,2000);
assert.equal(ledger(test).loans[0].received,500);
assert.equal(ledger(test).bills[0].paid,3000);
assert.throws(()=>verifiedSnapshot({events:[],people:[]},"official"));
assert.throws(()=>verifiedSnapshot({mode:"test",events:null,people:[]},"test"));
const reversed=snapshot("test",[...test.events,entry(8,"Reverse",0,{target:2})]);
assert.equal(ledger(reversed).live.some(e=>e.seq===2),false);
console.log("Financial reporting isolation: empty modes, mixed modes, cash, linked refunds, investment returns and mismatch rejection passed.");

const ui=fs.readFileSync("src/app/dashboard/finance/Finance.tsx","utf8"),exec=fs.readFileSync("src/components/ExecutiveSummary.tsx","utf8");
assert.match(ui,/verifiedSnapshot\(data,mode\)/);
assert.match(ui,/data\.mode===mode && ledger\(data\)/);
assert.match(ui,/set\(snapshot\)/);
assert.match(ui,/download\(report, mode\+"-"\+tab\)/);
assert.doesNotMatch(ui,/className="fm-mode-status"/);
assert.match(exec,/mode==="test"\?testFinance:officialFinance\.mode==="official"\?officialFinance:null/);
assert.doesNotMatch(exec,/className="fm-mode-status"/);
console.log("Mode switch, export and notification contracts passed.");

assert.equal(showReportingMode(snapshot("official")),false);
assert.equal(showReportingMode({...snapshot("official"),has_test_records:true}),true);
assert.equal(showReportingMode({...snapshot("official"),has_test_records:true,admin:false}),false);
assert.equal(showReportingMode({...snapshot("official"),has_test_records:true,verified:false}),false);
assert.equal(showReportingMode(snapshot("test")),false);
assert.equal(showReportingMode(snapshot("test",[entry(1,"Assign",0)])),false);
assert.equal(showReportingMode(test),true);
const expiryCode=ts.transpileModule(fs.readFileSync("src/lib/test-expiry.ts","utf8"),{compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022}}).outputText;
const {expiryState}=await import("data:text/javascript;base64,"+Buffer.from(expiryCode).toString("base64"));
const now=Date.parse("2026-12-17T00:00:00Z"),a={expires_at:new Date(now+90061000).toISOString(),paused_seconds:null,last_error:null};
assert.deepEqual(expiryState(a,now).parts,["01","01","01","01"]);
assert.equal(expiryState(a,now).status,"active");
assert.equal(expiryState(a,now+4000000).status,"soon");
assert.equal(expiryState(a,now+90000000).status,"critical");
assert.equal(expiryState(a,now+100000000).remaining,0);
assert.equal(expiryState(a,now+100000000).status,"expired");
assert.equal(expiryState({...a,expires_at:null,paused_seconds:123},now).remaining,123);
assert.equal(expiryState({...a,expires_at:null,paused_seconds:123},now+999999).status,"paused");
assert.equal(expiryState({...a,expires_at:null},now).status,"unscheduled");
assert.equal(expiryState({...a,last_error:"Protected record"},now).status,"blocked");
console.log("Conditional financial mode visibility and live countdown regression passed.");
