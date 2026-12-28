import { chromium } from "playwright";
import { createRequire } from "node:module";
import { writeFileSync } from "node:fs";
const require=createRequire(import.meta.url);
const axe=require.resolve("axe-core/axe.min.js");
const origin="https://idanrejubilantclub.vercel.app";
const browser=await chromium.launch({headless:true});
const results=[];
try{
 for(const viewport of [{width:320,height:720},{width:390,height:844},{width:1280,height:900}]){
  const context=await browser.newContext({viewport});
  const page=await context.newPage();
  for(const path of ["/","/login","/signup","/forgot-password"]){
   try{
    const response=await page.goto(origin+path,{waitUntil:"domcontentloaded",timeout:30000});
    await page.locator("body").waitFor();
    await page.evaluate(()=>document.fonts.ready);
    await page.addScriptTag({path:axe});
    const audit=await page.evaluate(()=>window.axe.run({runOnly:{type:"tag",values:["wcag2a","wcag2aa","wcag21a","wcag21aa","wcag22aa"]}}));
    const dimensions=await page.evaluate(()=>({scroll:document.documentElement.scrollWidth,viewport:innerWidth}));
    results.push({path,viewport:viewport.width,status:response?.status(),overflow:dimensions.scroll>dimensions.viewport+1,violations:audit.violations.map(v=>({id:v.id,impact:v.impact,count:v.nodes.length,helpUrl:v.helpUrl}))});
   }catch(e){results.push({path,viewport:viewport.width,error:String(e).slice(0,300)});}
  }
  for(const path of ["/admin","/dashboard/settings","/dashboard/ledger/verify","/dashboard/office/welfare","/dashboard/finance/reports","/dashboard/notifications"]){
   try{const response=await page.goto(origin+path,{waitUntil:"domcontentloaded",timeout:30000});results.push({protected:path,viewport:viewport.width,status:response?.status(),redirectedTo:new URL(page.url()).pathname,passed:new URL(page.url()).origin===origin&&new URL(page.url()).pathname==="/login"});}catch(e){results.push({protected:path,viewport:viewport.width,error:String(e).slice(0,300),passed:false});}
  }
  await context.close();
 }
}finally{await browser.close();}
writeFileSync("production-browser-assurance.json",JSON.stringify(results,null,2));
console.log(JSON.stringify(results));
const failures=results.filter(r=>r.error||r.passed===false||r.status>=400||r.overflow||r.violations?.length);
console.log("Audited "+results.length+" page/viewport checks; "+failures.length+" require review. Automated audit is not WCAG certification.");
if(failures.length)process.exitCode=1;
