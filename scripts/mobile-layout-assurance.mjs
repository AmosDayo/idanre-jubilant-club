import {chromium,webkit} from "playwright";
import postcss from "postcss";
import tailwindcss from "@tailwindcss/postcss";
import {readFileSync,writeFileSync} from "node:fs";
import assert from "node:assert/strict";
const read=p=>readFileSync(p,"utf8");
const files=[...read("src/app/layout.tsx").matchAll(/import "\.\/([^"]+\.css)";/g)].map(m=>"src/app/"+m[1]);
const shared=files.map(p=>read(p).replace(/@import "tailwindcss";/,"")).join("\n");
const route=read("src/app/members/directory-premium.css"),nav=read("src/components/portal-navigation.css");
const preflight=read("node_modules/tailwindcss/preflight.css");
const compiled=(await postcss([tailwindcss({base:process.cwd(),optimize:true})]).process('@import "tailwindcss";\n'+shared+nav+route,{from:"src/app/globals.css"})).css;
const icon='<svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8" fill="none" stroke="currentColor"/></svg>';
const metric=(label,short,value)=>'<div class="dp-metric"><span class="dp-icon">'+icon+'</span><div><span class="dp-metric-label">'+label+'</span><span class="dp-metric-short">'+short+'</span><span class="sr-only">'+label+'</span><strong>'+value+'</strong></div></div>';
const fixture=(order)=>'<!doctype html><html><head><meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover"><style>'+preflight+'\n'+(order==="compiled"?compiled:order==="route-last"?shared+nav+route:nav+route+shared)+'</style><style>.sr-only{position:absolute;width:1px;height:1px;padding:0;margin:-1px;overflow:hidden;clip:rect(0,0,0,0);white-space:nowrap;border:0}.relative{position:relative}.overflow-hidden{overflow:hidden}.flex{display:flex}.mt-7{margin-top:28px}</style></head><body><div class="ijc-nav"><div class="portal-bar"><nav class="portal-breadcrumb"><a href="#">Home</a><span class="portal-crumb">Directory</span></nav><div class="portal-search">'+icon+'<input placeholder="Search portal…"></div><div class="portal-bar-actions"><button aria-label="Dark mode">'+icon+'</button><a class="portal-notifications" href="#" aria-label="Notifications">'+icon+'</a></div></div><div class="workspace-tabs-bar"><div class="workspace-tabs-heading">Membership</div><nav class="workspace-tabs"><a href="#">Directory</a><a href="#">Accountability</a><a href="#">Member management</a></nav></div><button class="veil" aria-label="Close navigation"></button><aside id="portal-sidebar"><div class="ijc-brand"><a href="#"><strong class="ijc-monogram">IJC</strong><span>Idanre Jubilant Club<small>Management portal</small></span></a><button class="mobile" aria-label="Close menu">×</button></div><nav class="rail">'+Array.from({length:25},(_,i)=>'<a href="#">'+icon+'<span>Workspace navigation '+i+'</span></a>').join("")+'</nav><div class="rail-account-footer"><a class="rail-account" href="#"><span class="rail-avatar">I</span><span class="rail-account-copy"><strong>Idanre Club</strong><small>Administrator</small></span></a><div class="rail-exit"><button class="signout-button">Sign out</button></div></div></aside><nav class="ijc-dock">'+["Home","Finances","Meetings","Alerts","More"].map((x,i)=>'<button'+(i===0?' aria-current="page"':'')+'><span class="ijc-dock-icon">'+icon+(i===3?'<span class="ijc-dock-count">99+</span>':'')+'</span><span class="ijc-dock-label">'+x+'</span></button>').join("")+'</nav></div><main class="dp-page"><div class="dp-shell"><section class="dp-hero relative overflow-hidden"><div><span class="dp-kicker">IDANRE JUBILANT CLUB · MEMBERSHIP</span><h1>Member directory</h1><p>Find fellow members, club officers and shared membership records.</p><div class="dp-hero-count mt-7 flex"><span></span><span>10 members in the directory</span></div></div></section><section class="dp-metrics">'+metric("Visible members","Members",10)+metric("Represented leadership positions","Filled roles",1)+metric("Unrepresented leadership positions","Unrepresented roles",9)+'</section><section class="dp-panel"><div class="dp-browse-heading"><h2>Browse members</h2><p>Personal details are optional.</p><form class="portal-filterbar directory-filterbar"><div class="portal-search-field">'+icon+'<input placeholder="Search members…"></div><select><option>All club positions (10)</option><option>Immediate Past President (0)</option></select><select><option>Name: A–Z</option></select><button type="button" class="btn btn-primary">Search</button></form></div><ol class="dp-member-list">'+Array.from({length:20},(_,i)=>'<li class="directory-member-row" style="padding:14px"><a href="#">Member '+i+'</a></li>').join("")+'</ol><div class="overflow-x-auto"><table style="min-width:650px"><tbody><tr><td>Wide financial table scrolls within its own container.</td></tr></tbody></table></div></section></div></main><button class="chat-launch" aria-label="Assistant">'+icon+'</button></body></html>';
function html(order){
 const markup=fixture(order),dock=markup.match(/<nav class="ijc-dock">[\s\S]*?<\/nav>/)?.[0];
 assert.ok(dock,"Fixture must have the same dock as PortalNav");
 return markup.replace("<html>",'<html data-ijc-portal-shell="true">').replace("<body>",'<body><div id="ijc-viewport-shell"><div id="ijc-page-root">').replace(dock,"").replace('</main><button class="chat-launch"','</main></div><div id="ijc-mobile-dock-host">'+dock+'</div></div><button class="chat-launch"');
}
const results=[];
for(const [engine,launcher] of [["chromium",chromium],["webkit",webkit]]){
const browser=await launcher.launch({headless:true});
try{
 for(const order of ["route-last","shared-last","compiled"]){
 for(const viewport of [{width:320,height:640},{width:360,height:740},{width:390,height:844},{width:430,height:932},{width:768,height:1024},{width:844,height:390}]){
  const context=await browser.newContext({viewport,isMobile:true,hasTouch:true,deviceScaleFactor:2});
  const page=await context.newPage();
  await page.setContent(html(order));
  for(const mode of ["light","dark","large","simple"]){
   await page.evaluate(mode=>{document.querySelector(".ijc-nav").className="ijc-nav"+(mode==="dark"?" night":"");document.documentElement.dataset.ijcText=mode==="large"?"extra":"standard";document.documentElement.dataset.ijcSimple=String(mode==="simple");},mode);
   await page.evaluate(mode=>{const labels=mode==="large"?["Ilé","Ìṣúná","Àwọn ìpàdé","Àwọn ìkìlọ̀","Sí i"]:["Home","Finances","Meetings","Alerts","More"];document.querySelectorAll(".ijc-dock-label").forEach((el,i)=>el.textContent=labels[i]);},mode);
   await page.evaluate(()=>{document.documentElement.style.scrollBehavior="auto";document.getElementById("ijc-page-root").scrollTop=0;});
   const dockBefore=await page.locator(".ijc-dock").boundingBox();
   await page.evaluate(()=>document.getElementById("ijc-page-root").scrollTo(0,document.getElementById("ijc-page-root").scrollHeight));
   const dockAfter=await page.locator(".ijc-dock").boundingBox();
   const dockMetrics=await page.evaluate(()=>{const d=document.querySelector(".ijc-dock"),r=d.getBoundingClientRect(),s=getComputedStyle(d),b=document.body.getBoundingClientRect(),items=[...d.children].map(e=>{const a=e.getBoundingClientRect();return {left:a.left,right:a.right,top:a.top,bottom:a.bottom,width:a.width,height:a.height,scrollWidth:e.scrollWidth,clientWidth:e.clientWidth};});d.scrollLeft=100;d.scrollTop=100;return {left:r.left,right:r.right,bottom:r.bottom,width:innerWidth,height:innerHeight,bodyLeft:b.left,bodyRight:b.right,overflow:s.overflow,touch:s.touchAction,scrollLeft:d.scrollLeft,scrollTop:d.scrollTop,scrollWidth:d.scrollWidth,clientWidth:d.clientWidth,scrollHeight:d.scrollHeight,clientHeight:d.clientHeight,items,pageScroll:document.getElementById("ijc-page-root").scrollTop,documentScroll:scrollY,position:s.position,detached:!document.getElementById("ijc-page-root").contains(d),scrollportWidth:document.getElementById("ijc-page-root").clientWidth};});
   assert.ok(dockMetrics.pageScroll>0,"Page should scroll independently");
   assert.ok(Math.abs(dockBefore.y-dockAfter.y)<=1,"Dock moved with page");
   assert.ok(Math.abs(dockMetrics.bottom-dockMetrics.height)<=1&&Math.abs(dockMetrics.left)<=1&&Math.abs(dockMetrics.right-dockMetrics.width)<=1,"Dock must hug viewport edges");
   assert.ok(Math.abs(dockMetrics.bodyLeft)<=1&&Math.abs(dockMetrics.bodyRight-dockMetrics.width)<=1,"Body must fill viewport");
   assert.ok(["clip","hidden"].includes(dockMetrics.overflow));assert.equal(dockMetrics.touch,"pinch-zoom");
   assert.equal(dockMetrics.position,"static");assert.ok(dockMetrics.detached,"Dock must be outside the scrollport");assert.equal(dockMetrics.documentScroll,0);assert.ok(Math.abs(dockMetrics.scrollportWidth-dockMetrics.width)<=1,"Page scrollport lost viewport width");
   assert.equal(dockMetrics.scrollLeft,0);assert.equal(dockMetrics.scrollTop,0);
   assert.ok(dockMetrics.scrollWidth<=dockMetrics.clientWidth+1&&dockMetrics.scrollHeight<=dockMetrics.clientHeight+1,"Dock overflow "+JSON.stringify(dockMetrics));
   assert.equal(dockMetrics.items.length,5);
   for(const item of dockMetrics.items)assert.ok(item.width>=44&&item.height>=44&&item.left>=dockMetrics.left&&item.right<=dockMetrics.right+1&&item.scrollWidth<=item.clientWidth+1,"Dock item clipped "+JSON.stringify(dockMetrics));
   await page.evaluate(()=>{document.getElementById("ijc-page-root").scrollTop=0;});
   if(engine==="chromium"&&order==="compiled"&&viewport.width===360&&mode==="light"){
    const session=await context.newCDPSession(page);const dock=await page.locator(".ijc-dock").boundingBox();const x=Math.round(dock.x+dock.width/2),y=Math.round(dock.y+dock.height/2);
    await session.send("Input.dispatchTouchEvent",{type:"touchStart",touchPoints:[{x,y}]});
    for(let i=1;i<=5;i++){await session.send("Input.dispatchTouchEvent",{type:"touchMove",touchPoints:[{x,y:y-i*20}]});await page.waitForTimeout(20);}
    await session.send("Input.dispatchTouchEvent",{type:"touchEnd",touchPoints:[]});await page.waitForTimeout(150);
    assert.equal(await page.locator("#ijc-page-root").evaluate(e=>e.scrollTop),0,"Swipe on dock scrolled the content");await session.detach();
   }
   const before=await page.evaluate(()=>{const rect=s=>document.querySelector(s).getBoundingClientRect();const hero=rect(".dp-hero"),metrics=rect(".dp-metrics");return {width:document.documentElement.clientWidth,windowWidth:innerWidth,scrollWidth:document.documentElement.scrollWidth,header:rect(".portal-bar").width,main:rect("main").width,dock:rect(".ijc-dock").width,heroLeft:hero.left,heroRight:innerWidth-hero.right,metricHeight:metrics.height,columns:getComputedStyle(document.querySelector(".dp-metrics")).gridTemplateColumns.split(" ").length,searchHeight:rect(".portal-search").height,tableScrollable:document.querySelector(".overflow-x-auto").scrollWidth>document.querySelector(".overflow-x-auto").clientWidth};});
   await page.evaluate(()=>document.querySelector(".ijc-nav").classList.add("expanded"));
   const after=await page.evaluate(()=>{const rect=s=>document.querySelector(s).getBoundingClientRect(),drawer=rect("#portal-sidebar"),veil=rect(".veil"),footer=rect(".rail-account-footer"),rail=document.querySelector(".rail");return {height:innerHeight,drawerTop:drawer.top,drawerBottom:drawer.bottom,veilBottom:veil.bottom,footerBottom:footer.bottom,railScrollable:rail.scrollHeight>rail.clientHeight,dockVisibility:getComputedStyle(document.querySelector(".ijc-dock")).visibility,assistantDisplay:getComputedStyle(document.querySelector(".chat-launch")).display};});
   const result={engine,order,viewport,mode,before,after,dockMetrics};results.push(result);
   const near=(a,b)=>Math.abs(a-b)<=1;
   assert.ok(near(before.width,before.windowWidth),"Unexpected viewport gutter "+JSON.stringify(result));
   for(const key of ["header","main","dock"])assert.ok(near(before[key],before.width),"Width "+key+" "+JSON.stringify(result));
   assert.ok(before.scrollWidth<=before.width+1,"Page overflow "+JSON.stringify(result));
   assert.ok(near(before.heroLeft,before.heroRight),"Unequal margins "+JSON.stringify(result));
   assert.ok(before.searchHeight>=44,"Search touch target");
   if(viewport.width<=760&&["light","dark"].includes(mode))assert.equal(before.columns,3);
   if(viewport.width<=760&&["large","simple"].includes(mode))assert.equal(before.columns,1);
   assert.ok(near(after.drawerTop,0)&&near(after.drawerBottom,after.height)&&near(after.veilBottom,after.height),"Drawer/veil must fill viewport "+JSON.stringify(result));
   assert.ok(near(after.footerBottom,after.height),"Footer not anchored "+JSON.stringify(result));
   assert.ok(after.railScrollable,"Rail must be independently scrollable");
   assert.equal(after.dockVisibility,"hidden");assert.equal(after.assistantDisplay,"none");
  }
  await page.evaluate(()=>{document.querySelector(".ijc-nav").className="ijc-nav";document.documentElement.dataset.ijcText="standard";document.documentElement.dataset.ijcSimple="false";});
  for(const [name,markup] of [["dashboard",'<main class="md-page"><div class="md-shell"><section class="md-hero">Dashboard</section></div></main>'],["finance",'<main class="fin"><div class="wrap"><section class="hero">Finance</section></div></main>'],["admin",'<main id="admin-page-content"><div class="max-w-7xl"><section>Administration</section></div></main>']]){
   await page.locator("main").evaluate((el,markup)=>{el.outerHTML=markup;},markup);
   const widths=await page.evaluate(()=>({viewport:innerWidth,root:document.getElementById("ijc-page-root").clientWidth,main:document.querySelector("main").getBoundingClientRect().width,document:document.documentElement.scrollWidth}));
   assert.ok(Math.abs(widths.viewport-widths.root)<=1&&Math.abs(widths.viewport-widths.main)<=1&&widths.document<=widths.viewport+1,name+" width "+JSON.stringify(widths));
  }
  await context.close();
 }
 }
}finally{writeFileSync("mobile-layout-assurance.json",JSON.stringify(results,null,2));await browser.close();}
}
console.log("Mobile layout fixture checks passed: "+results.length+" combinations of viewport, preferences and stylesheet ordering. No authenticated production session used.");
