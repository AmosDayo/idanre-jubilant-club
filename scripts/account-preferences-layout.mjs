import {build} from "esbuild";
import {chromium} from "playwright";
import {createRequire} from "node:module";
import {readFileSync,writeFileSync,mkdtempSync,rmSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import assert from "node:assert/strict";
const require=createRequire(import.meta.url),read=p=>readFileSync(p,"utf8"),tmp=mkdtempSync(join(tmpdir(),"ijc-settings-")),bundle=join(tmp,"fixture.js"),results=[];
const fixture=String.raw`
const user={id:"fixture",email_confirmed_at:"2026-01-01"};
const profile={id:"fixture",full_name:"Illustrative Member",role:"admin",membership_number:"IJC-001",membership_status:"Active",phone:"+2348000000000",date_of_birth:null,share_avatar:false,share_bio:false,share_occupation:false,email_notifications_enabled:true};
const birthday={sharing:false,notices:true,has_date:false};
const consent={finance:false,meeting:false};
window.fixture={profile,birthday,consent,calls:[],rejectNext:false};
function reject(){if(!window.fixture.rejectNext)return false;window.fixture.rejectNext=false;return true}
export function createClient(){return {auth:{getUser:async()=>({data:{user}}),mfa:{getAuthenticatorAssuranceLevel:async()=>({data:{currentLevel:"aal2"}})}},from(table){let patch=null;return {select(){return this},eq(){return this},update(values){patch=values;return this},async single(){if(patch){window.fixture.calls.push({table,patch});if(reject())return {error:{message:"fixture rejection"}};Object.assign(profile,patch)}return {data:{...profile}}},async maybeSingle(){return {data:{club_position:"President"}}}}},async rpc(name,p={}){window.fixture.calls.push({name,p});if(reject())return {error:{message:"fixture rejection"}};if(name==="club_birthday_preferences"){if(p.p_share!=null)birthday.sharing=p.p_share;if(p.p_notices!=null)birthday.notices=p.p_notices;return {data:{...birthday}}}if(name==="club_whatsapp_preferences"){if(p.p_enabled!=null)consent.finance=p.p_enabled;return {data:{enabled:consent.finance}}}if(name==="club_meeting_whatsapp_preferences"){if(p.p_enabled!=null)consent.meeting=p.p_enabled;return {data:{enabled:consent.meeting,club_enabled:false}}}return {error:{message:"unexpected fixture RPC"}}}}}
export async function signedAvatarUrl(){return null}
`;
const stubs={
 "next/link":'import React from "react";export default function Link({children,...props}){return <a {...props}>{children}</a>}',
 "next/image":'import React from "react";export default function Image({fill,sizes,...props}){return <img {...props}/>}',
 "next/navigation":'export function redirect(){throw Error("Unexpected redirect")}export function useRouter(){return {refresh(){}}}',
 "@/components/RoleNavigation":'import React from "react";export default function RoleNavigation(){return <div className={"ijc-nav"+(document.documentElement.dataset.fixtureDark==="true"?" night":"")}/>}',
 "@/components/ClubMark":'import React from "react";export default function ClubMark(){return <span aria-hidden="true">IJC</span>}',
 "@/lib/supabase/client":fixture,"@/lib/supabase/server":fixture,"@/lib/supabase/avatars":fixture
};
let browser;
try{
 await build({stdin:{contents:'import React from "react";import {createRoot} from "react-dom/client";import Account from "./src/app/dashboard/settings/page";import Notices from "./src/app/dashboard/notifications/preferences/page";import {ClubInstallProvider} from "./src/components/InstallClubApp";const Component=location.pathname==="/settings"?Account:Notices;Component().then(content=>createRoot(document.getElementById("root")).render(<ClubInstallProvider>{content}</ClubInstallProvider>)).catch(e=>{document.body.textContent=String(e);});',resolveDir:process.cwd(),loader:"tsx"},bundle:true,platform:"browser",format:"iife",jsx:"automatic",outfile:bundle,loader:{".css":"empty"},plugins:[{name:"fixture",setup(b){b.onResolve({filter:/^(next\/(link|image|navigation)|@\/(components\/(RoleNavigation|ClubMark)|lib\/supabase\/(client|server|avatars)))$/},args=>({path:args.path.startsWith("@/lib/supabase/")?"@/lib/supabase/client":args.path,namespace:"fixture"}));b.onLoad({filter:/.*/,namespace:"fixture"},args=>({contents:stubs[args.path],loader:"tsx",resolveDir:process.cwd()}));}}],logLevel:"warning"});
 const css=read("node_modules/tailwindcss/preflight.css")+"\n"+[...read("src/app/layout.tsx").matchAll(/import "\.\/([^"]+\.css)";/g)].map(m=>read("src/app/"+m[1]).replace(/@import "tailwindcss";/,"")).join("\n")+"\n"+["src/app/dashboard/settings/account-centre.css","src/app/dashboard/notifications/notification-centre.css","src/app/dashboard/preferences-v3.css"].map(read).join("\n");
 browser=await chromium.launch({headless:true});
 for(const viewport of [{width:320,height:640},{width:390,height:844},{width:844,height:390},{width:1280,height:900}]){
  for(const mode of ["standard","extra","dark"]){
   const context=await browser.newContext({viewport,hasTouch:viewport.width<1000});
   await context.addInitScript(()=>{Object.defineProperty(navigator,"serviceWorker",{configurable:true,value:{getRegistration:async()=>undefined}});if(!("PushManager" in window))Object.defineProperty(window,"PushManager",{value:function(){}});});
   const page=await context.newPage();
   await page.route("**/*",async route=>{const url=new URL(route.request().url());if(url.origin!=="http://localhost:7777")return route.abort();if(url.pathname==="/api/notifications/push")return route.fulfill({json:{enabled:false,publicKey:null}});return route.fulfill({contentType:"text/html",body:'<!doctype html><html lang="en" data-ijc-text="'+(mode==="extra"?"extra":"standard")+'" data-fixture-dark="'+(mode==="dark")+'"><head><meta name="viewport" content="width=device-width, initial-scale=1"><title>Account preference fixture</title><style>'+css+'</style></head><body><div id="root"></div></body></html>'});});
   for(const path of ["/settings#account-privacy","/preferences"]){
    await page.goto("http://localhost:7777"+path);await page.addScriptTag({path:bundle});
    await page.locator(".prefs-shell").waitFor();
    if(path.startsWith("/settings")){
     const privacy=page.locator("#account-privacy");await privacy.locator("summary").first().waitFor();
     await page.waitForFunction(()=>document.querySelector("#account-privacy")?.open===true);
     const photo=page.getByRole("switch",{name:/Profile photograph/});await photo.waitFor();
     await photo.click();await page.waitForFunction(()=>window.fixture.profile.share_avatar===true);await page.waitForFunction(()=>document.querySelector('#account-privacy input[role="switch"]')?.checked===true);
     await page.evaluate(()=>window.fixture.rejectNext=true);await photo.click();await page.getByRole("alert").filter({hasText:"Could not confirm"}).waitFor();assert.equal(await photo.isChecked(),true);
     const birthday=page.getByRole("switch",{name:/Birthday sharing/});await birthday.waitFor();await birthday.click();await page.waitForFunction(()=>window.fixture.birthday.sharing===true);assert.equal(await page.evaluate(()=>window.fixture.birthday.notices),true);
     assert.equal(await page.getByRole("switch",{name:/Birthday & celebration alerts/}).count(),0);
     assert.equal(await page.locator("#account-profile").evaluate(el=>el.open),false);
     await page.locator("#account-profile > summary").click();assert.equal(await page.locator("#account-profile").evaluate(el=>el.open),true);
    }else{
     const email=page.getByRole("switch",{name:/Email notifications/});await email.waitFor();await email.click();await page.waitForFunction(()=>window.fixture.profile.email_notifications_enabled===false);assert.equal(await email.isChecked(),false);
     const finance=page.getByRole("switch",{name:/Financial updates/}),meeting=page.getByRole("switch",{name:/Meeting invitations/});await finance.waitFor();await meeting.waitFor();await finance.click();await page.waitForFunction(()=>window.fixture.consent.finance===true);assert.equal(await meeting.isChecked(),false);
     const alerts=page.getByRole("switch",{name:/Birthday & celebration alerts/});await alerts.waitFor();await alerts.click();await page.waitForFunction(()=>window.fixture.birthday.notices===false);assert.equal(await page.evaluate(()=>window.fixture.birthday.sharing),false);
     assert.equal(await page.getByRole("switch",{name:/Birthday sharing/}).count(),0);
    }
    await page.addScriptTag({path:require.resolve("axe-core/axe.min.js")});
    const result=await page.evaluate(async()=>({width:innerWidth,scroll:document.documentElement.scrollWidth,rows:[...document.querySelectorAll(".prefs-row,.prefs-switch")].filter(x=>x.getClientRects().length).map(x=>x.getBoundingClientRect().height),violations:(await window.axe.run({runOnly:{type:"rule",values:["label","button-name","link-name","aria-valid-attr-value","aria-allowed-attr","duplicate-id-aria"]}})).violations.map(v=>({id:v.id,count:v.nodes.length}))}));
    results.push({path,viewport,mode,...result});assert.ok(result.scroll<=viewport.width+1,"Horizontal overflow "+JSON.stringify(results.at(-1)));assert.ok(result.rows.every(h=>h>=43.5),"Touch target too short");assert.equal(result.violations.length,0,JSON.stringify(result.violations));
   }
   await context.close();
  }
 }
 console.log("Account preference browser checks passed: "+results.length+" page/viewport/appearance combinations; real components with isolated mocked account and delivery data.");
}finally{writeFileSync("account-preferences-layout.json",JSON.stringify(results,null,2));if(browser)await browser.close();rmSync(tmp,{recursive:true,force:true});}
