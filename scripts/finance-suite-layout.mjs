import assert from "node:assert/strict";
import {readFileSync,writeFileSync,mkdirSync,rmSync} from "node:fs";
import {join} from "node:path";
import {pathToFileURL} from "node:url";
import ts from "typescript";
import {createElement} from "react";
import {renderToStaticMarkup} from "react-dom/server";
import {chromium} from "playwright";
const read=p=>readFileSync(p,"utf8"),dir=join(process.cwd(),".finance-suite-fixture-"+process.pid);
mkdirSync(dir);
const compile=(src)=>ts.transpileModule(src,{compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX}}).outputText;
let browser;
const results=[];
try{
 const src="src/app/dashboard/finance/";
 writeFileSync(join(dir,"ledger.mjs"),compile(read(src+"ledger.ts")));
 writeFileSync(join(dir,"suite-model.mjs"),compile(read(src+"suite-model.ts")).replaceAll('"./ledger"','"./ledger.mjs"'));
 writeFileSync(join(dir,"link.mjs"),'import {createElement} from "react";export default function Link(props){return createElement("a",props,props.children);}');
 writeFileSync(join(dir,"assurance.mjs"),compile(read("src/components/FinanceAssurance.tsx")).replaceAll('"next/link"','"./link.mjs"').replaceAll('"@/app/dashboard/finance/ledger"','"./ledger.mjs"').replaceAll('"@/lib/operational-insights.mjs"','"../src/lib/operational-insights.mjs"').replace(/^import .*\.css";$/gm,""));
 writeFileSync(join(dir,"suite.mjs"),compile(read(src+"FinanceSuite.tsx")).replaceAll('"next/link"','"./link.mjs"').replaceAll('"./ledger"','"./ledger.mjs"').replaceAll('"./suite-model"','"./suite-model.mjs"').replaceAll('"@/components/FinanceAssurance"','"./assurance.mjs"'));
 const {FinancialReports,FinancialLedger,InvestmentPortfolio}=await import(pathToFileURL(join(dir,"suite.mjs")).href);
 const year=String(new Date().getUTCFullYear());
 const entry=(seq,kind,day,amount,extra={})=>({seq,kind,day,amount,created_at:day+"T12:00:00Z",author:"Fixture officer",member:null,person:null,note:kind+" illustrative record",period:null,target:null,rate:null,maturity:null,...extra});
 const data={mode:"official",me:"fixture",secretary:"fixture",admin:false,verified:true,closed:null,people:[{id:"fixture",name:"Fixture member"}],events:[entry(1,"Opening",year+"-01-01",987654321.23),entry(2,"Investment",year+"-01-03",123456789.01,{note:"Example long investment name for responsive layout",rate:12,maturity:(+year+1)+"-01-03"}),entry(3,"Interest",year+"-01-04",1234.56,{target:2}),...Array.from({length:25},(_,i)=>entry(i+4,"Expense",year+"-01-05",98765.43,{note:"Example long description of a financial entry that must wrap correctly"}))]};
 const common=read("node_modules/tailwindcss/preflight.css")+"\n"+[...read("src/app/layout.tsx").matchAll(/import "\.\/([^"]+\.css)";/g)].map(m=>read("src/app/"+m[1]).replace(/@import "tailwindcss";/,"")).join("\n");
 const css=common+"\n"+["finance.css","finance-premium.css","ledger-posting.css","ledger-operations.css","finance-suite.css"].map(p=>read(src+p)).join("\n")+read("src/app/advanced-operations.css");
 const fixtures=[["reports",FinancialReports,{data,budgets:[{day:year+"-01-01",amount:150000}],unavailable:false}],["ledger",FinancialLedger,{data,audit:false,stale:false}],["audit",FinancialLedger,{data,audit:true,stale:false}],["investments",InvestmentPortfolio,{data,stale:false,canOperate:true}]];
 browser=await chromium.launch({headless:true});
 for(const viewport of [{width:320,height:640},{width:390,height:844},{width:844,height:390},{width:1280,height:900}]){
 const context=await browser.newContext({viewport,deviceScaleFactor:1,hasTouch:viewport.width<1000});
 const page=await context.newPage();
 for(const [name,Component,props] of fixtures){
  const markup=renderToStaticMarkup(createElement(Component,props));
  for(const mode of ["standard","extra"]){
   await page.setContent('<!doctype html><html data-ijc-text="'+mode+'"><head><meta name="viewport" content="width=device-width, initial-scale=1"><style>'+css+'</style></head><body><main class="fin finance-premium finance-suite-v3"><div class="wrap">'+markup+'</div></main></body></html>');
   const result=await page.evaluate(()=>{const metrics=document.querySelector(".fs-metrics"),stack=document.querySelector(".fs-stack");return {viewport:innerWidth,scroll:document.documentElement.scrollWidth,stack:stack.getBoundingClientRect().width,columns:getComputedStyle(metrics).gridTemplateColumns.split(" ").length,controls:[...document.querySelectorAll(".fs-switches button,.fs-switches a,.fs-exports button")].map(x=>x.getBoundingClientRect().height),rows:document.querySelectorAll(".fs-transaction:not(.fs-page-hidden)").length};});
   results.push({name,mode,viewport,...result});
   assert.ok(result.scroll<=viewport.width+1,"Horizontal overflow: "+JSON.stringify(results.at(-1)));
   assert.equal(result.columns,viewport.width<=760?(mode==="extra"?1:2):4,"KPI columns");
   assert.ok(result.controls.every(x=>x>=43.5),"Small touch target");
   if(name==="ledger"||name==="audit"){assert.equal(result.rows,20);await page.locator(".fs-transaction summary").first().click();assert.ok(await page.locator(".fs-transaction").first().evaluate(el=>el.open));}
   if(name==="investments")await page.locator(".fs-investment details summary").first().click();
  }
 }
 await context.close();
 }
 console.log("Finance Suite rendered browser checks passed: "+results.length+" combinations of page, viewport and text size.");
}finally{writeFileSync("finance-suite-layout.json",JSON.stringify(results,null,2));if(browser)await browser.close();rmSync(dir,{recursive:true,force:true});}
