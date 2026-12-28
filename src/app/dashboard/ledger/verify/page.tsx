import Link from "next/link";
import {redirect} from "next/navigation";
import {createClient} from "@/lib/supabase/server";
import {ledger,money,value,type Snapshot} from "../../finance/ledger";
import RoleNavigation from "@/components/RoleNavigation";
import "../../../advanced-operations.css";
export default async function VerifyReceipt({searchParams}:{searchParams:Promise<{receipt?:string}>}){
 const {receipt}=await searchParams,reference=typeof receipt==="string"?receipt.trim().toUpperCase().slice(0,40):"",match=/^(?:IJC-)?([1-9]\d{0,15})$/.exec(reference),seq=match?Number(match[1]):null;
 const db=await createClient(),{data:{user},error}=await db.auth.getUser();if(error||!user)redirect("/login");
 const profile=await db.from("profiles").select("role").eq("id",user.id).single();if(profile.error||!profile.data)throw Error("Unable to verify access.");
 const response=await db.rpc("finance_read_personal");
 const data=response.data as Snapshot|null,available=!response.error&&data?.mode==="personal"&&data.me===user.id&&Array.isArray(data.events)&&Array.isArray(data.people);
 const entry=available&&seq!==null&&Number.isSafeInteger(seq)?data!.events.find(e=>e.seq===seq&&e.kind==="Payment"&&e.member===user.id):null;
 const posted=entry&&ledger(data!).live.some(e=>e.seq===entry.seq);
 return <><RoleNavigation userId={user.id} role={profile.data.role}/><main id="main-content" tabIndex={-1} className="mx-auto max-w-3xl px-4 py-8 pb-28"><section className="op-register"><h1 className="serif text-3xl">Verify a payment receipt</h1><p>Check your own recorded ledger receipt. This does not verify bank settlement independently or provide a public certificate.</p><form action="/dashboard/ledger/verify" method="get" className="op-form"><label>Receipt reference<input name="receipt" defaultValue={reference} placeholder="IJC-123" required maxLength={40}/></label><button className="btn btn-primary">Verify receipt</button></form>{reference&&<div role="status" className="op-result">{!available?"Personal ledger unavailable.":!entry?"No matching payment receipt in your authorised records.":posted?<><strong>Recorded payment · IJC-{entry.seq}</strong><p>{money(value(entry))} · {entry.day}</p><Link className="btn btn-outline" href={"/dashboard/ledger/"+entry.seq}>Open receipt</Link></>:<><strong>Reversed payment · IJC-{entry.seq}</strong><p>This entry is no longer a valid posted receipt. Contact the Financial Secretary.</p></>}</div>}<Link className="underline" href="/dashboard/ledger">Return to my finances</Link></section></main></>;
}
