import sharp from "sharp";
import {mkdir,readFile,writeFile,copyFile} from "node:fs/promises";
import {createHash} from "node:crypto";
import {fileURLToPath} from "node:url";
const dir=new URL("../public/brand/",import.meta.url);
await mkdir(dir,{recursive:true});
const source=await readFile(new URL("jubilant-master.svg",dir));
// Content addressing covers changes to artwork and to icon-generation rules.
const version=createHash("sha256").update(source).update(await readFile(new URL(import.meta.url))).digest("hex").slice(0,16);
const navy="#061a37";
const mark="jubilant-mark-"+version+".svg";
const maskable="jubilant-maskable-"+version+".png";
const icon=n=>"jubilant-icon-"+n+"-"+version+".png";
const dest=name=>fileURLToPath(new URL(name,dir));
await writeFile(dest(mark),source);
// Keep the legacy paths working for old cached pages and manifests.
await writeFile(new URL("../public/favicon.svg",import.meta.url),source);
await writeFile(dest("jubilant-mark-v3.svg"),source);
for(const n of [180,192,512]){
  let image=sharp(source).resize(n,n);
  if(n===180)image=image.flatten({background:navy}).removeAlpha();
  await image.png().toFile(dest(icon(n)));
  await copyFile(dest(icon(n)),dest("jubilant-icon-"+n+"-v3.png"));
}
// Android adaptive icons must be opaque; keep the mark within the central safe circle.
const inset=await sharp(source).resize(432,432).png().toBuffer();
const composed=await sharp({create:{width:512,height:512,channels:3,background:navy}}).composite([{input:inset,left:40,top:40}]).png().toBuffer();
await sharp(composed).flatten({background:navy}).removeAlpha().png().toFile(dest(maskable));
await copyFile(dest(maskable),dest("jubilant-maskable-v4.png"));
const assets={mark:"/brand/"+mark,favicon:"/favicon.svg?v="+version,apple:"/brand/"+icon(180),icon192:"/brand/"+icon(192),icon512:"/brand/"+icon(512),maskable:"/brand/"+maskable};
await writeFile(new URL("../src/lib/brand-assets.generated.ts",import.meta.url),"// Generated from public/brand/jubilant-master.svg. Do not edit.\nexport const brandVersion="+JSON.stringify(version)+";\nexport const brandAssets="+JSON.stringify(assets,null,2)+" as const;\n");
console.log("Circular IJC artwork: generated content-versioned website, PWA and Apple icons ("+version+").");
