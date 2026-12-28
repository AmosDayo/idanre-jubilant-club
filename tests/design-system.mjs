import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const read = path => readFileSync(path, "utf8");
const css = read("src/app/design-tokens.css");
const layout = read("src/app/layout.tsx");
const shared = read("src/app/design-system.css");
for (const file of ["design-tokens.css","design-system.css"]) assert.ok(layout.includes('import "./'+file+'";'), file);
const colors = Object.fromEntries([...css.matchAll(/--(ijc-[\w-]+):\s*(#[\da-f]{6})\s*;/gi)].slice(0, 0)); // resolve per theme below
const light = css.split("@media screen")[0];
const dark = css.split("@media screen")[1];
const parse = text => Object.fromEntries([...text.matchAll(/--(ijc-[\w-]+):\s*([^;]+);/g)].map(m=>[m[1],m[2].trim()]));
const base = parse(light);
const night = {...base,...parse(dark)};
function resolve(tokens,key,seen=new Set()){
  assert.ok(!seen.has(key), "Token cycle "+key); seen.add(key);
  const v=tokens[key]; assert.ok(v,key);
  const alias=v.match(/^var\(--([\w-]+)\)$/);
  return alias?resolve(tokens,alias[1],seen):v;
}
const luminance = hex => {
  assert.match(hex,/^#[0-9a-f]{6}$/i);
  const c=hex.slice(1).match(/../g).map(x=>parseInt(x,16)/255).map(x=>x<=.04045?x/12.92:((x+.055)/1.055)**2.4);
  return c[0]*.2126+c[1]*.7152+c[2]*.0722;
};
const contrast=(a,b)=>{const x=luminance(a),y=luminance(b);return (Math.max(x,y)+.05)/(Math.min(x,y)+.05)};
for(const theme of [base,night]){
  for(const [a,b] of [["ink","surface"],["muted","surface"],["muted","bg"],["accent","surface"],["primary-ink","primary-bg"],["success-ink","success-bg"],["warning-ink","warning-bg"],["danger-ink","danger-bg"],["neutral-ink","neutral-bg"],["info-ink","info-bg"]]){
    assert.ok(contrast(resolve(theme,"ijc-"+a),resolve(theme,"ijc-"+b))>=4.5,a+" on "+b);
  }
  assert.ok(contrast(resolve(theme,"ijc-control-line"),resolve(theme,"ijc-surface"))>=3);
}
assert.equal(base["ijc-card-radius"],"16px");
assert.equal(base["ijc-control-radius"],"10px");
assert.equal(base["ijc-banner-radius"],"20px");
assert.equal(base["ijc-touch"],"44px");
for(const [file,token] of [["src/app/portal-design.css","--pd-bg:var(--ijc-bg)"],["src/app/mobile-system.css","--ui-field:var(--ijc-surface)"],["src/app/dashboard/finance/finance-premium.css","--fp-bg:var(--ijc-bg)"],["src/app/public-experience.css","--public-gold:var(--ijc-gold)"]]) assert.ok(read(file).includes(token),file);
assert.match(shared,/prefers-reduced-motion/);
assert.match(shared,/forced-colors/);
console.log("Shared premium design tokens and WCAG contrast contracts passed");
