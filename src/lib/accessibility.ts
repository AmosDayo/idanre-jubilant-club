export const defaultLanguage = "en";
export type SiteLanguage = "en" | "yo";

export type AccessibilityPreferences={size:"standard"|"large"|"extra",contrast:boolean,motion:boolean,simple:boolean,lowData:boolean;language?:SiteLanguage};
export const defaults:AccessibilityPreferences={size:"standard",contrast:false,motion:false,simple:false,lowData:false,language:defaultLanguage};
export const preferenceKey="ijc-accessibility-v1";
export const preferenceEvent="ijc-accessibility-changed";
export function normalizePreferences(raw:unknown):AccessibilityPreferences{
 const p=raw&&typeof raw==="object"?raw as Record<string,unknown>:{};
 return {size:p.size==="large"||p.size==="extra"?p.size:"standard",contrast:p.contrast===true,motion:p.motion===true,simple:p.simple===true,lowData:p.lowData===true,language:p.language==="yo"?"yo":defaultLanguage};
}
let activePreferences: AccessibilityPreferences | undefined;

export function readPreferences() {
  if (activePreferences) return activePreferences;
  try { return normalizePreferences(JSON.parse(localStorage.getItem(preferenceKey) || "null")); }
  catch { return { ...defaults }; }
}
export function applyPreferences(p:AccessibilityPreferences){const d=document.documentElement.dataset;d.ijcText=p.size;d.ijcContrast=String(p.contrast);d.ijcMotion=String(p.motion);d.ijcSimple=String(p.simple);d.ijcLowData=String(p.lowData);d.ijcLanguage=p.language??defaultLanguage;}
export function savePreferences(p:AccessibilityPreferences){const v=normalizePreferences(p);applyPreferences(v);let saved=true;try {
  localStorage.setItem(preferenceKey, JSON.stringify(v));
  activePreferences = undefined;
 } catch {
  activePreferences = v;
  saved = false;
 }window.dispatchEvent(new Event(preferenceEvent));return saved;}
