import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {inflateSync} from "node:zlib";
const read=p=>readFileSync(p,"utf8");
const svg=read("public/brand/jubilant-mark-v2.svg");
assert.equal(read("public/favicon.svg"),svg);
assert.match(svg,/viewBox="0 0 128 128"/);
assert.match(svg,/#102b3f/);assert.match(svg,/#d8bd76/);
for(const n of [180,192,512]){
 const png=readFileSync("public/brand/jubilant-icon-"+n+"-v2.png");
 assert.deepEqual([...png.subarray(0,8)],[137,80,78,71,13,10,26,10]);
 assert.equal(png.readUInt32BE(16),n);assert.equal(png.readUInt32BE(20),n);
 const chunks=[];let off=8;while(off+12<=png.length){const len=png.readUInt32BE(off);const name=png.toString("ascii",off+4,off+8);if(name==="IDAT")chunks.push(png.subarray(off+8,off+8+len));off+=len+12;}
 const pixels=inflateSync(Buffer.concat(chunks));assert.equal(pixels.length,n*(1+n/2));assert.ok(pixels.some(x=>x!==0));
}
const manifest=read("src/app/manifest.ts"),layout=read("src/app/layout.tsx");
assert.match(manifest,/display:"standalone"/);
assert.match(manifest,/jubilant-icon-192-v2.png/);assert.match(manifest,/jubilant-icon-512-v2.png/);assert.match(manifest,/purpose:"maskable"/);assert.match(layout,/apple:.*jubilant-icon-180-v2.png/);
for(const component of ["PublicSite","PortalNav","MobileNavigation","AccessLayout"])assert.match(read("src/components/"+component+".tsx"),/<ClubMark size=/);
assert.match(read("src/components/PublicSite.tsx"),/info\.crest/);
assert.match(read("src/components/PageLoader.tsx"),/favicon\.svg\?v=2/);
console.log("Unified digital brand and app icon contracts passed.");
