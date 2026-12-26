"use client";
import {useEffect,useState} from "react";
import {money} from "@/app/dashboard/finance/ledger";
type RecordRow={reference:string;state:string;period:string;amount_kobo:number;checkout_url:string|null};
type Obligation={seq:number;period:string;kind:string;note:string;available:number};
type Data={enabled:boolean;records:RecordRow[];obligations:Obligation[]};
export default function OnlineCheckout(){
 const [data,setData]=useState<Data|null>(null),[selected,setSelected]=useState(""),[busy,setBusy]=useState(false),[notice,setNotice]=useState("");
 async function load(){try{const r=await fetch("/api/payments/gateway",{cache:"no-store"});if(!r.ok)throw Error();setData(await r.json());}catch{setNotice("Online checkout status unavailable. Manual submission is still available.");}}
 useEffect(()=>{void load();},[]);
 async function run(action:"start"|"verify",reference?:string){
 if(busy)return;if(action==="start"&&!window.confirm("Continue to Paystack to pay the selected outstanding charge? The club ledger updates only after independent verification."))return;
 setBusy(true);setNotice("");try{const r=await fetch("/api/payments/gateway",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({action,reference,obligation:selected})});const v=await r.json();
 if(!r.ok){setNotice(v.error||"Payment unavailable");await load();return;}
 if(action==="start"&&typeof v.url==="string"){const u=new URL(v.url);if(u.origin!=="https://checkout.paystack.com")throw Error();window.location.assign(u.href);return;}
 setNotice("Payment submitted for independent review. Your ledger will update only after approval.");await load();
 }catch{setNotice("Check your existing payment reference before retrying.");}finally{setBusy(false);}}
 if(!data&&!notice)return null;
 return <section className="panel p-5 my-4" aria-labelledby="online-checkout-title"><h2 id="online-checkout-title" className="serif text-2xl">Online payment</h2>
 {!data?.enabled?<p className="text-sm">Online checkout is not currently enabled. Use the existing payment submission form below.</p>:<>
 <p className="text-sm">Pay your own outstanding charge through Paystack. No card or bank credentials are stored by the club.</p>
 <label className="block mt-3">Select an outstanding charge<select className="field" value={selected} onChange={e=>setSelected(e.target.value)}><option value="">Choose dues or levy</option>{data.obligations.map(o=><option key={o.seq} value={o.seq}>{o.period.slice(0,7)} · {o.kind}: {o.note} · {money(Math.round(o.available*100))}</option>)}</select></label>
 <button type="button" className="btn btn-primary mt-3" disabled={busy||!selected} onClick={()=>void run("start")}>Continue to Paystack</button></>}
 {!!data?.records.length&&<div className="mt-4"><h3 className="font-semibold">Online payment references</h3>{data.records.map(r=><article key={r.reference} className="border-t py-3"><p>{money(r.amount_kobo)} · {r.period.slice(0,7)} · {r.state.replaceAll("_"," ")}</p><p className="text-xs break-all">{r.reference}</p>{r.state!=="submitted"&&r.state!=="failed"&&<div className="flex gap-2 flex-wrap mt-2">{r.checkout_url&&<a className="btn btn-outline" href={r.checkout_url}>Resume checkout</a>}<button type="button" className="btn btn-outline" disabled={busy} onClick={()=>void run("verify",r.reference)}>Verify and submit for review</button></div>}</article>)}</div>}
 {notice&&<p role="status" className="mt-3">{notice}</p>}</section>;
}
