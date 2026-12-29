import {build} from "esbuild";
import {chromium,webkit} from "playwright";
import {readFileSync,writeFileSync,mkdtempSync,rmSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import assert from "node:assert/strict";
import postcss from "postcss";
import tailwindcss from "@tailwindcss/postcss";
const read=p=>readFileSync(p,"utf8"),tmp=mkdtempSync(join(tmpdir(),"ijc-help-v5-")),bundle=join(tmp,"fixture.js"),results=[];
const html='<!doctype html><html data-ijc-portal-shell="true"><head><meta name="viewport" content="width=device-width,initial-scale=1"><style>CSS</style></head><body><div id="ijc-viewport-shell"><div id="ijc-page-root"><div class="ijc-nav"></div><div id="fixture"></div></div><div id="ijc-mobile-dock-host"><nav class="ijc-dock"><button>Home</button><button>Finances</button><button>Meetings</button><button>Alerts</button><button>More</button></nav></div></div></body></html>';
const source='import React from "react";import{createRoot}from"react-dom/client";import Help from "./src/components/HelpCentre";const p=new URLSearchParams(location.search);createRoot(document.getElementById("fixture")).render(<Help memberId="fixture" admin={p.get("role")==="admin"} active={p.get("role")!=="inactive"} officer={p.get("role")==="admin"||p.get("role")==="officer"}/>);';
try{
 await build({stdin:{contents:source,resolveDir:process.cwd(),loader:"tsx"},bundle:true,platform:"browser",format:"iife",jsx:"automatic",outfile:bundle,plugins:[{name:"link",setup(b){b.onResolve({filter:/^next\/link$/},()=>({path:"link",namespace:"mock"}));b.onLoad({filter:/.*/,namespace:"mock"},()=>({contents:'import React from "react";export default function Link({children,...props}){return <a {...props}>{children}</a>}',loader:"tsx",resolveDir:process.cwd()}));}}]});
 const shared=[...read("src/app/layout.tsx").matchAll(/import "\.\/([^"]+\.css)";/g)].map(m=>read("src/app/"+m[1]).replace(/@import "tailwindcss";/,"")).join("\n");
 const css=(await postcss([tailwindcss({base:process.cwd(),optimize:true})]).process('@import "tailwindcss";\n'+shared,{from:"src/app/globals.css"})).css;
 for(const [engine,launcher] of [["chromium",chromium],["webkit",webkit]]){
  const browser=await launcher.launch({headless:true});
  try{
   for(const viewport of [{width:320,height:640},{width:390,height:844},{width:1440,height:900}])for(const mode of ["light","dark","extra"])for(const role of ["member","admin","inactive","officer"]){
    const context=await browser.newContext({viewport,isMobile:viewport.width<1050,hasTouch:viewport.width<1050});
    const page=await context.newPage();
    await page.route("http://fixture.test/**",r=>r.fulfill({contentType:"text/html",body:html.replace("CSS",css)}));
    await page.goto("http://fixture.test/?role="+role);
    await page.evaluate(mode=>{document.querySelector(".ijc-nav").className="ijc-nav"+(mode==="dark"?" night":"");document.documentElement.dataset.ijcText=mode==="extra"?"extra":"standard";},mode);
    await page.addScriptTag({path:bundle});await page.locator(".ijc-help-list summary").first().waitFor();
    const layout=await page.evaluate(()=>{const main=document.querySelector(".ijc-help"),hero=document.querySelector(".ijc-v5-hero"),m=main.getBoundingClientRect(),h=hero.getBoundingClientRect(),dock=document.querySelector(".ijc-dock");return {width:innerWidth,scroll:document.documentElement.scrollWidth,left:h.left-m.left,right:m.right-h.right,overflow:[...document.querySelectorAll(".ijc-help-topic,.ijc-help-list summary,.ijc-help-search")].some(e=>e.scrollWidth>e.clientWidth+2),pseudo:getComputedStyle(document.querySelector(".ijc-help-list summary"),"::after").content,dockOutside:!document.querySelector("#ijc-page-root").contains(dock)}});
    assert.ok(layout.scroll<=layout.width+1,JSON.stringify(layout));assert.ok(Math.abs(layout.left-layout.right)<=1,JSON.stringify(layout));assert.equal(layout.overflow,false);assert.equal(layout.pseudo,"none");assert.ok(layout.dockOutside);
    const query=page.locator(".ijc-help-search input");
    await query.fill("payment review");
    if(role==="admin"||role==="officer"){assert.equal(await page.locator(".ijc-help-list summary").count(),1);await page.locator(".ijc-help-list summary").click();assert.equal(await page.locator(".ijc-help-list details").evaluate(e=>e.open),true);}
    else assert.equal(await page.locator(".ijc-help-list summary").count(),0);
    await query.fill("zznonexistentxx");assert.equal(await page.locator(".ijc-help-empty").count(),1);
    await page.getByRole("button",{name:"Clear filters"}).click();
    assert.ok(await page.locator(".ijc-help-list summary").count()>0);
    assert.equal(await page.getByRole("link",{name:/Ask Jubilant/}).count(),role==="inactive"?0:1);
    results.push({engine,viewport,mode,role,...layout});await context.close();
   }
  }finally{await browser.close();}
 }
}finally{writeFileSync("support-v5-layout.json",JSON.stringify(results,null,2));rmSync(tmp,{recursive:true,force:true});}
console.log("Support v5 actual component browser checks passed: "+results.length+" combinations.");
