"use client";
import {useEffect,useState,useRef} from "react";
import Link from "next/link";
import {readPreferences,preferenceEvent} from "@/lib/accessibility";
const steps=[
 {en:["Check your dues","Your statement shows charges and payments already verified by the club."],yo:["Ṣàyẹ̀wò owó ẹgbẹ́ rẹ","Àkọsílẹ̀ rẹ fi owó tí o jẹ àti owó tí ẹgbẹ́ ti jẹ́rìí sí hàn."],href:"/dashboard/ledger"},
 {en:["Submit a payment","After paying by bank transfer, submit the date, reference and amount for verification."],yo:["Fi ẹ̀rí ìsanwó ránṣẹ́","Lẹ́yìn tí o bá san owó nípasẹ̀ báńkì, fi ọjọ́, nọ́mbà ìtọ́kasí àti iye owó ránṣẹ́."],href:"/dashboard/ledger#submit-payment"},
 {en:["Stay informed","Read club notifications and announcements."],yo:["Mọ ohun tó ń ṣẹlẹ̀","Ka àwọn ìfitónilétí àti ìkéde ẹgbẹ́."],href:"/dashboard/notifications"},
 {en:["Make the site easier to use","Open Accessibility to change text size and other display preferences."],yo:["Mú kí lílo ojúlé rọrùn","Yí ìwọ̀n ọ̀rọ̀ àti àwọn àṣàyàn ìrànlọ́wọ́ padà."],href:"/help/accessibility"}
];
export default function MemberWelcomeGuide({memberId,compact=false}:{memberId:string;compact?:boolean}){
 const [open,setOpen]=useState(false),[index,setIndex]=useState(0),[lang,setLang]=useState<"en"|"yo">("en");const title=useRef<HTMLHeadingElement>(null);const key="ijc-welcome-v1:"+memberId;
 useEffect(()=>{const update=()=>setLang(readPreferences().language||"en");update();window.addEventListener(preferenceEvent,update);window.addEventListener("storage",update);return()=>{window.removeEventListener(preferenceEvent,update);window.removeEventListener("storage",update);};},[]);
 useEffect(()=>{try{setOpen(localStorage.getItem(key)!=="done");}catch{}},[key]);
 function close(){try{localStorage.setItem(key,"done");}catch{}setOpen(false);}
 function move(n:number){setIndex(n);requestAnimationFrame(()=>title.current?.focus());}
 const step=steps[index],text=step[lang];return <section className={compact?"md-panel md-guide ijc-welcome-v5":"panel ijc-welcome-v5"} aria-label="Member welcome guide"><div className="flex flex-wrap items-center justify-between gap-3"><h2 className="serif text-2xl">{lang==="yo"?"Bí a ṣe bẹ̀rẹ̀":"Getting started"}</h2>{open&&<button className="btn btn-outline" type="button" onClick={()=>setOpen(false)}>{lang==="yo"?"Pa ìtọ́sọ́nà dé":"Collapse guide"}</button>}{!open&&<button className="btn btn-outline" type="button" onClick={()=>{setIndex(0);setOpen(true);}}>Open guide</button>}</div>{open&&<div className="space-y-3 mt-3" lang={lang}><div className="ijc-guide-progress"><p aria-live="polite">{lang==="yo"?"Ìgbésẹ̀":"Step"} {index+1} / {steps.length}</p><progress aria-label={lang==="yo"?"Ìlọsíwájú ìtọ́sọ́nà":"Welcome guide progress"} value={index+1} max={steps.length}/></div><h3 tabIndex={-1} ref={title} className="text-xl font-semibold">{text[0]}</h3><p>{text[1]}</p><Link className="btn btn-outline" href={step.href}>{lang==="yo"?"Ṣí ojú ìwé":"Open page"}</Link><div className="flex flex-wrap gap-3"><button className="btn btn-outline" disabled={index===0} onClick={()=>move(index-1)}>{lang==="yo"?"Padà":"Back"}</button><button className="btn btn-primary" onClick={()=>index===steps.length-1?close():move(index+1)}>{index===steps.length-1?(lang==="yo"?"Parí":"Finish"):(lang==="yo"?"Tẹ̀síwájú":"Next")}</button><button className="btn btn-outline" onClick={close}>{lang==="yo"?"Fò ó":"Skip guide"}</button></div></div>}</section>;
}
