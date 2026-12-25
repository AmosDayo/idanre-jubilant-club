import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {createHash} from "node:crypto";
import sharp from "sharp";
await import("../scripts/generate-brand-icons.mjs");
const read=p=>readFileSync(p,"utf8");
const source=readFileSync("public/brand/jubilant-approved-v3.webp");
assert.equal(createHash("sha256").update(source).digest("hex"),"bc6796ea81af421ac5a8a4fdfa8d29a1bb1aed40aacdc6c19ea6bd3b6ddbb9c7");
const svg=read("public/brand/jubilant-mark-v3.svg");
assert.equal(read("public/favicon.svg"),svg);
assert.ok(svg.includes(source.toString("base64")));
assert.match(svg,/rx="125"/);
for(const n of [180,192,512]){
 const icon=sharp("public/brand/jubilant-icon-"+n+"-v3.png");
 const meta=await icon.metadata();assert.equal(meta.width,n);assert.equal(meta.height,n);assert.equal(meta.format,"png");
 if(n!==180){const corner=await icon.extract({left:0,top:0,width:1,height:1}).ensureAlpha().raw().toBuffer();assert.equal(corner[3],0);}
}
const maskable=await sharp("public/brand/jubilant-maskable-v4.png").metadata();
assert.equal(maskable.width,512);assert.equal(maskable.height,512);assert.equal(maskable.hasAlpha,false);assert.equal(maskable.channels,3);
for(const [left,top] of [[0,0],[511,0],[0,511],[511,511]]){
 const pixel=await sharp("public/brand/jubilant-maskable-v4.png").extract({left,top,width:1,height:1}).raw().toBuffer();
 assert.deepEqual([...pixel],[7,30,53],"Maskable corner must be solid navy");
}
const manifest=read("src/app/manifest.ts"),layout=read("src/app/layout.tsx");
assert.match(manifest,/display:"standalone"/);assert.match(manifest,/jubilant-icon-192-v3.png/);assert.match(manifest,/jubilant-icon-512-v3.png/);assert.match(manifest,/jubilant-maskable-v4.png.*purpose:"maskable"/);assert.match(layout,/apple:.*jubilant-icon-180-v3.png/);
for(const component of ["PublicSite","PortalNav","MobileNavigation","AccessLayout"])assert.match(read("src/components/"+component+".tsx"),/<ClubMark size=/);
assert.match(read("src/components/ClubMark.tsx"),/jubilant-mark-v3.svg/);assert.match(read("src/components/PublicSite.tsx"),/info\.crest/);assert.match(read("src/components/PageLoader.tsx"),/favicon\.svg\?v=3/);
console.log("Approved artwork and app icon contracts passed.");
