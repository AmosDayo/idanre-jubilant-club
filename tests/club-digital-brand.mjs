import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {createHash} from "node:crypto";
import sharp from "sharp";
await import("../scripts/generate-brand-icons.mjs");
const read=p=>readFileSync(p,"utf8");
const source=readFileSync("public/brand/jubilant-master.svg");
const version=createHash("sha256").update(source).update(readFileSync("scripts/generate-brand-icons.mjs")).digest("hex").slice(0,16);
const generated=read("src/lib/brand-assets.generated.ts");
assert.ok(generated.includes(JSON.stringify(version)));
const svg=source.toString();
assert.match(svg,/<circle cx="627" cy="627" r="627" fill="#061a37"/);
assert.doesNotMatch(svg,/<text\b|<rect\b|stroke=/);
assert.equal(read("public/favicon.svg"),svg);
assert.equal(read("public/brand/jubilant-mark-v3.svg"),svg);
assert.equal(read("public/brand/jubilant-mark-"+version+".svg"),svg);
for(const n of [180,192,512]){
 const filename="jubilant-icon-"+n+"-"+version+".png";
 assert.ok(generated.includes("/brand/"+filename));
 const icon=sharp("public/brand/"+filename);
 const meta=await icon.metadata();assert.equal(meta.width,n);assert.equal(meta.height,n);assert.equal(meta.format,"png");
 const corner=await icon.extract({left:0,top:0,width:1,height:1}).ensureAlpha().raw().toBuffer();
 assert.equal(corner[3],n===180?255:0);
 assert.deepEqual(readFileSync("public/brand/"+filename),readFileSync("public/brand/jubilant-icon-"+n+"-v3.png"));
}
const filename="jubilant-maskable-"+version+".png";
assert.ok(generated.includes("/brand/"+filename));
const maskable=sharp("public/brand/"+filename);
const meta=await maskable.metadata();assert.equal(meta.width,512);assert.equal(meta.height,512);assert.equal(meta.hasAlpha,false);assert.equal(meta.channels,3);
const raw=await maskable.raw().toBuffer();
for(const [x,y] of [[0,0],[511,0],[0,511],[511,511]])assert.deepEqual([...raw.subarray((y*512+x)*3,(y*512+x)*3+3)],[6,26,55]);
let goldCount=0;
for(let y=0;y<512;y++)for(let x=0;x<512;x++){
 const i=(y*512+x)*3;
 if(raw[i]>125&&raw[i+1]>90&&raw[i]-raw[i+2]>60){goldCount++;assert.ok(Math.hypot(x-255.5,y-255.5)<=204.8,"Gold monogram must stay within the Android maskable safe circle");}
}
assert.ok(goldCount>5000,"Maskable icon must retain the gold artwork");
assert.deepEqual(readFileSync("public/brand/"+filename),readFileSync("public/brand/jubilant-maskable-v4.png"));
const manifest=read("src/app/manifest.ts"),layout=read("src/app/layout.tsx");
assert.match(manifest,/id:"\/",start_url:"\/",scope:"\/",display:"standalone"/);
for(const name of ["icon192","icon512","mark","maskable"])assert.ok(manifest.includes("brandAssets."+name));
assert.match(manifest,/src:brandAssets\.maskable.*purpose:"maskable"/);
assert.match(layout,/apple:.*brandAssets\.apple/);
for(const component of ["PublicSite","PortalNav","MobileNavigation","AccessLayout"])assert.match(read("src/components/"+component+".tsx"),/<ClubMark size=/);
assert.match(read("src/components/ClubMark.tsx"),/src=\{brandAssets\.mark\}/);
assert.match(read("src/components/PageLoader.tsx"),/src=\{brandAssets\.mark\}/);
assert.match(read("src/components/PublicSite.tsx"),/info\.crest/);
assert.match(read("src/app/public-experience.css"),/\.club-brand-frame\{border:0;border-radius:50%;background:transparent/);
for(const command of ["dev","build","typecheck"])assert.match(JSON.parse(read("package.json")).scripts[command],/^npm run brand:icons &&/);
console.log("Circular IJC artwork, content-addressed app refresh, icon safe zone and branding contracts passed.");
