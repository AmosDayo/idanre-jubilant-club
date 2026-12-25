import sharp from "sharp";
import {mkdir} from "node:fs/promises";
const dir=new URL("../public/brand/",import.meta.url);
await mkdir(dir,{recursive:true});
const source=new URL("jubilant-approved-v3.webp",dir);
const {fileURLToPath}=await import("node:url");
const mask=Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512"><rect x="5" y="6" width="501" height="498" rx="125" fill="white"/></svg>');
const rounded=await sharp(fileURLToPath(source)).resize(512,512).ensureAlpha().composite([{input:mask,blend:"dest-in"}]).png().toBuffer();
for(const n of [180,192,512]){
 let icon=sharp(rounded).resize(n,n);
 if(n===180)icon=icon.flatten({background:"#071e35"});
 await icon.png().toFile(fileURLToPath(new URL("jubilant-icon-"+n+"-v3.png",dir)));
}
const inset=await sharp(rounded).resize(344,344).png().toBuffer();
// Composite first: Sharp may introduce an alpha channel during compositing.
const composed=await sharp({create:{width:512,height:512,channels:3,background:"#071e35"}}).composite([{input:inset,left:84,top:84}]).png().toBuffer();
// A second pipeline flattens the final pixels, ensuring a fully opaque RGB maskable icon.
await sharp(composed).flatten({background:"#071e35"}).removeAlpha().png().toFile(fileURLToPath(new URL("jubilant-maskable-v4.png",dir)));
console.log("Approved Jubilant artwork: generated rounded PWA and Apple icons.");
