export type AccessibilityPreferences={size:"standard"|"large"|"extra",contrast:boolean,motion:boolean,simple:boolean,lowData:boolean};
export const defaults:AccessibilityPreferences={size:"standard",contrast:false,motion:false,simple:false,lowData:false};
export const preferenceKey="ijc-accessibility-v1";
export const preferenceEvent="ijc-accessibility-changed";
export function normalizePreferences(raw:unknown):AccessibilityPreferences{
 const p=raw&&typeof raw==="object"?raw as Record<string,unknown>:{};
 return {size:p.size==="large"||p.size==="extra"?p.size:"standard",contrast:p.contrast===true,motion:p.motion===true,simple:p.simple===true,lowData:p.lowData===true};
}
export function readPreferences(){try{return normalizePreferences(JSON.parse(localStorage.getItem(preferenceKey)||"null"));}catch{return {...defaults};}}
export function applyPreferences(p:AccessibilityPreferences){const d=document.documentElement.dataset;d.ijcText=p.size;d.ijcContrast=String(p.contrast);d.ijcMotion=String(p.motion);d.ijcSimple=String(p.simple);d.ijcLowData=String(p.lowData);}
export function savePreferences(p:AccessibilityPreferences){const v=normalizePreferences(p);applyPreferences(v);let saved=true;try{localStorage.setItem(preferenceKey,JSON.stringify(v));}catch{saved=false;}window.dispatchEvent(new Event(preferenceEvent));return saved;}
