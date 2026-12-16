import assert from "node:assert/strict";import {readFileSync} from "node:fs";
const css=readFileSync("src/components/position-tree.css","utf8");
const lum=h=>{const rgb=h.match(/[a-f0-9]{2}/gi).map(x=>parseInt(x,16)/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4);return .2126*rgb[0]+.7152*rgb[1]+.0722*rgb[2];};
const contrast=(a,b)=>(Math.max(lum(a),lum(b))+.05)/(Math.min(lum(a),lum(b))+.05);
for(const [fg,bg] of [["#102b3f","#ffffff"],["#415669","#ffffff"],["#075e4b","#ffffff"],["#75470d","#ffffff"],["#f3dcac","#102b3f"],["#f3dcac","#174b4b"],["#ffffff","#174b4b"],["#f1d89e","#174b4b"],["#edf5fa","#162938"],["#c1d3df","#162938"],["#8ee8c7","#162938"],["#f3d28e","#162938"],["#edf5fa","#254457"],["#c1d3df","#254457"],["#8ee8c7","#254457"],["#f3d28e","#254457"],["#075e4b","#eaf3ef"],["#75470d","#eaf3ef"]])assert.ok(contrast(fg,bg)>=4.5,fg+" on "+bg);
for(const [fg,bg] of [["#8a744a","#fafbf9"],["#bca16a","#101d28"],["#82958e","#ffffff"],["#8299a9","#162938"]])assert.ok(contrast(fg,bg)>=3,fg+" on "+bg);
assert.match(css,/\.office \.position-workspace \.position-banner h2\{color:#ffffff!important/);assert.match(css,/\.position-node-main strong\{color:var\(--pt-ink\)!important/);assert.match(css,/body:has\(\.ijc-nav.night\) \.office \.position-workspace/);console.log("Position tree palette contrast contracts passed");
