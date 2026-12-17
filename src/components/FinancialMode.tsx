"use client";
import {useRef,useState} from "react";
import "./financial-mode.css";
import {ShieldCheck,FlaskConical,ChevronDown,Check,X,ArrowRight} from "lucide-react";
type Mode="official"|"test";
export default function FinancialMode({mode,onChange,disabled=false}:{mode:Mode;onChange:(mode:Mode)=>void;disabled?:boolean}){
 const dialog=useRef<HTMLDialogElement>(null),trigger=useRef<HTMLButtonElement>(null);
 const [choice,setChoice]=useState<Mode>(mode);
 return <div className="fm-control"><button ref={trigger} type="button" className="fm-trigger" data-mode={mode} disabled={disabled} aria-haspopup="dialog" onClick={()=>{setChoice(mode);dialog.current?.showModal();}}>{mode==="test"?<FlaskConical size={17}/>:<ShieldCheck size={17}/>}<span className="fm-trigger-label">Reporting mode</span><span className="fm-current">{mode==="test"?"Test only":"Official"}</span><ChevronDown size={15}/></button>
 <dialog ref={dialog} className="fm-dialog" aria-labelledby="fm-title" onClose={()=>trigger.current?.focus()} onClick={e=>{if(e.target===e.currentTarget&&e.clientX!==0){const r=e.currentTarget.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)e.currentTarget.close();}}}>
 <div className="fm-heading"><span className="fm-eyebrow">FINANCIAL WORKSPACE</span><button type="button" className="fm-close" aria-label="Close reporting mode" onClick={()=>dialog.current?.close()}><X size={20}/></button><h2 id="fm-title">Choose reporting mode</h2><p>Switch the dataset for financial reports. Your choice does not change any recorded transactions.</p></div>
 <div className="fm-options" role="radiogroup" aria-label="Financial reporting dataset">{([{id:"official",title:"Official mode",description:"Genuine club transactions and balances. Test records are excluded.",Icon:ShieldCheck},{id:"test",title:"Test mode",description:"Confirmed dummy transactions only. Read-only reporting.",Icon:FlaskConical}] as const).map(({id,title,description,Icon})=><label key={id} className="fm-option" data-kind={id} data-selected={choice===id}><input type="radio" name="financial-mode" value={id} checked={choice===id} onChange={()=>setChoice(id)}/><span className="fm-option-icon"><Icon size={23}/></span><span className="fm-option-copy"><strong>{title}</strong><small>{description}</small></span><span className="fm-check" aria-hidden="true">{choice===id&&<Check size={16}/>}</span></label>)}</div>
 <div className="fm-foot"><p><ShieldCheck size={15}/> Restricted to verified administrators only.</p><div><button type="button" className="fm-cancel" onClick={()=>dialog.current?.close()}>Cancel</button><button type="button" className="fm-apply" disabled={disabled||choice===mode} onClick={()=>{dialog.current?.close();if(choice!==mode)onChange(choice);}}>Apply mode <ArrowRight size={16}/></button></div></div>
 </dialog></div>;
}
