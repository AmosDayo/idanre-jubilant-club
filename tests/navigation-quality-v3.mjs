import assert from "node:assert/strict";
import {readFileSync,readdirSync,existsSync} from "node:fs";
import {join} from "node:path";
import ts from "typescript";
const read=p=>readFileSync(p,"utf8");
function files(dir){return readdirSync(dir,{withFileTypes:true}).flatMap(x=>x.isDirectory()?files(join(dir,x.name)):[join(dir,x.name)]);}
const routeFiles=files("src/app").filter(p=>/\/(?:page|route)\.tsx?$/.test(p));
const routePatterns=routeFiles.map(p=>p.replace(/^src\/app/,"").replace(/\/(?:page|route)\.tsx?$/,"").split("/").filter(Boolean).map(s=>s.startsWith("[")?(s.startsWith("[...")?".+":"[^/]+"):s.replace(/[.*+?^$(){}|\\]/g,"\\$&")).join("/")).map(p=>new RegExp("^/"+p+"/?$"));
const audit=[];
for(const path of files("src").filter(p=>/\.tsx$/.test(p))){
 const sf=ts.createSourceFile(path,read(path),ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX);
 const visit=n=>{if(ts.isJsxAttribute(n)&&n.name.getText(sf)==="href"){
 const v=n.initializer,expr=v&&ts.isJsxExpression(v)?v.expression:v;
 if(expr&&(ts.isStringLiteral(expr)||ts.isNoSubstitutionTemplateLiteral(expr))){
 const href=expr.text;if(href.startsWith("/")&&!href.startsWith("//")){
 const target=href.split(/[?#]/)[0];
 if(!routePatterns.some(r=>r.test(target))&&!existsSync("public"+target))audit.push({path,href});
 }else if(/^\s*(javascript|data|vbscript):/i.test(href)||href.startsWith("//"))assert.fail("Unsafe literal href "+path+" "+href);
 }}ts.forEachChild(n,visit);};visit(sf);
}
// Report unresolved static destinations rather than silently treating dynamic wrapper routes as validated.
assert.equal(audit.length,0,JSON.stringify(audit));
const nav=read("src/components/PortalNav.tsx"),dash=read("src/app/dashboard/page.tsx"),profile=read("src/app/members/[id]/page.tsx"),updates=read("src/app/updates/page.tsx"),resources=read("src/app/resources/ResourceWorkspace.tsx"),finance=read("src/app/dashboard/finance/FinanceSuite.tsx"),executive=read("src/components/ExecutiveSummary.tsx");
assert.match(nav,/item\.href, item/);assert.match(nav,/\/events#event-/);assert.match(nav,/\/updates\?q=/);
assert.doesNotMatch(dash,/label:"My statement"|label:"Meetings"|href="\/dashboard\/actions">My responsibilities/);
assert.match(profile,/href="\/dashboard\/settings#account-profile"/);assert.doesNotMatch(profile,/label:"Edit profile"/);
assert.equal((updates.match(/href="\/updates"/g)||[]).length,1);
assert.doesNotMatch(resources,/>Clear search<\/Link>/);
assert.doesNotMatch(finance,/aria-label="Ledger views"/);
assert.match(executive,/operating\("Operating income"\)/);assert.match(executive,/operating\("Operating expenditure"\)/);
const compile=s=>ts.transpileModule(s,{compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022}}).outputText;
const ledgerUrl="data:text/javascript;base64,"+Buffer.from(compile(read("src/app/dashboard/finance/ledger.ts"))).toString("base64");
const modelUrl="data:text/javascript;base64,"+Buffer.from(compile(read("src/app/dashboard/finance/suite-model.ts")).replace('"./ledger"',JSON.stringify(ledgerUrl))).toString("base64");
const {ledgerFiltersFromQuery,operatingLedgerHref,matchesLedgerKind,filterLedger}=await import(modelUrl);
const query=Object.fromEntries(new URL("https://example.test"+operatingLedgerHref("2026","2026-12-29","quarterly","2026-Q4","Operating income")).searchParams);
assert.deepEqual(ledgerFiltersFromQuery(query),{q:"",from:"2026-10-01",to:"2026-12-29",kind:"Operating income",member:"",status:""});
assert.equal(ledgerFiltersFromQuery({kind:"garbage",from:"2026-02-30"}).kind,"");
assert.equal(ledgerFiltersFromQuery({from:"2026-02-30"}).from,"");
assert.equal(matchesLedgerKind("Operating income","Payment"),true);assert.equal(matchesLedgerKind("Operating income","Redemption"),false);
assert.equal(matchesLedgerKind("Operating expenditure","Refund"),true);assert.equal(matchesLedgerKind("Operating expenditure","Investment"),false);
const entry=(seq,kind,day,amount)=>({seq,kind,day,amount,created_at:day+"T12:00Z",author:"Fixture",member:null,person:null,note:"",period:null,target:null,rate:null,maturity:null});
const snapshot={people:[],events:[entry(1,"Payment","2026-10-01",50),entry(2,"Interest","2026-11-01",20),entry(3,"Expense","2026-11-02",10),entry(4,"Investment","2026-12-01",30),entry(5,"Income","2026-09-01",500)]};
assert.equal(filterLedger(snapshot,false,ledgerFiltersFromQuery(query)).inflows,7000);
assert.equal(filterLedger(snapshot,false,{...ledgerFiltersFromQuery(query),kind:"Operating expenditure"}).outflows,1000);
console.log("Navigation quality: "+routeFiles.filter(p=>p.includes("/page.")).length+" page entry points, static internal link targets, deduplication and filtered operating ledger verified.");

const list=read("src/components/NotificationsList.tsx"),meeting=read("src/components/MeetingCentre.tsx");
assert.equal((list.match(/href="\/dashboard\/notifications\/preferences"/g)||[]).length,1);
assert.doesNotMatch(list,/<h4>\{info.href\?<Link/);
assert.doesNotMatch(meeting,/<h3><Link href=\{home\+"\/"\+m.id\}/);
assert.match(meeting,/\/dashboard\/actions#meeting-actions/);
assert.doesNotMatch(profile,/<ProfileEditor/);
const {presentation}=await import("../src/lib/notification-centre.mjs");
assert.equal(presentation({href:"/events/00000000-0000-0000-0000-000000000001",type:"event",title:"Event"}).href,"/events#event-00000000-0000-0000-0000-000000000001");
