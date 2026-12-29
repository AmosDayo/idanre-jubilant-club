"use client";
import {useState,useEffect,useCallback,useRef,type FormEvent} from "react";
import {Cake,CalendarDays,Gift,Heart,ArrowRight} from "lucide-react";
import Link from "next/link";
import {createClient} from "@/lib/supabase/client";
import {startAutoRefresh} from "@/lib/auto-refresh";
import {readCelebrations,nextThirty,displayDate,type CelebrationData,type Birthday} from "@/lib/birthday-centre";
import BirthdayPreferences from "@/components/BirthdayPreferences";
import "./celebrations.css";
function WishForm({birthday,onSaved}:{birthday:Birthday;onSaved:()=>void}){
 const [reaction,setReaction]=useState("🎉"),[message,setMessage]=useState(""),[status,setStatus]=useState(""),[busy,setBusy]=useState(false),lock=useRef(false);
 async function submit(e:FormEvent){e.preventDefault();if(lock.current)return;lock.current=true;setBusy(true);setStatus("");try{const r=await createClient().rpc("club_send_birthday_wish",{p_member:birthday.member,p_reaction:reaction,p_message:message});if(r.error)throw Error();setStatus(r.data?"Your wish was sent.":"You have already sent a wish this year.");onSaved();}catch{setStatus("Unable to send the wish. Refresh and try again.");}finally{lock.current=false;setBusy(false);}}
 if(birthday.sent)return <p className="bc-note"><Heart size={17}/> Birthday wish sent.</p>;
 return <details className="bc-wish-form"><summary><Gift size={18}/> Send birthday wishes</summary><form onSubmit={submit}><label>Celebration reaction<select value={reaction} onChange={e=>setReaction(e.target.value)}>{[["🎉","Celebrate"],["🎂","Birthday cake"],["❤️","Love"],["🙏","Blessings"]].map(([v,label])=><option key={v} value={v}>{v} {label}</option>)}</select></label><label>Personal message (optional)<textarea rows={3} maxLength={300} value={message} onChange={e=>setMessage(e.target.value)} placeholder="Wishing you a wonderful birthday!"/></label><p>Only the celebrant can read your wish. One wish per celebrant each year.</p><button type="submit" disabled={busy}>{busy?"Sending…":"Send wish"}</button><p role="status">{status}</p></form></details>;
}
export default function Birthdays(){
 const [data,setData]=useState<CelebrationData|null>(null),[error,setError]=useState(""),[filter,setFilter]=useState("upcoming");
 const load=useCallback(async()=>{try{const r=await createClient().rpc("club_birthday_centre");const result=readCelebrations(r.data);if(r.error||!result)throw Error();setData(result);setError("");}catch{setData(null);setError("Celebrations temporarily unavailable.");}},[]);
 useEffect(()=>startAutoRefresh(load),[load]);
 const today=data?.today||"",items=data?.birthdays||[],celebrants=items.filter(b=>b.next_date===today),month=data?items.filter(b=>b.day.slice(3)===new Date(today+"T12:00:00Z").toLocaleDateString("en-GB",{month:"short",timeZone:"UTC"})):[],upcoming=data?items.filter(b=>b.next_date>today&&b.next_date<=nextThirty(today)):[],list=filter==="all"?items.filter(b=>b.next_date!==today):filter==="month"?month.filter(b=>b.next_date!==today):upcoming;
 return <div id="birthdays" className="bc-stack">{error&&<p role="alert">{error}</p>}{!data&&!error&&<p role="status">Loading celebrations…</p>}
 {data&&<><section className="bc-metrics" aria-label="Celebration overview">{[["Today",celebrants.length],["This month",month.length],["Next 30 days",upcoming.length]].map(([label,value])=><article className="bc-panel" key={label}><CalendarDays size={20}/><strong>{value}</strong><span>{label}</span></article>)}</section>
 <section className="bc-panel"><h2><Cake size={23}/> Today’s celebrants</h2>{celebrants.length?<div className="bc-grid">{celebrants.map(b=><article id={"birthday-"+b.member} className="bc-celebrant" key={b.member}><span className="bc-avatar"><Cake size={32}/></span><span className="bc-kicker">HAPPY BIRTHDAY</span><h3>{b.mine?"Happy birthday to you!":b.name}</h3><p>{b.day} · Wishing you joy, good health and many more wonderful years.</p><Link href={"/members/"+b.member}>Member profile <ArrowRight size={16}/></Link>{!b.mine&&<WishForm birthday={b} onSaved={()=>void load()}/>}</article>)}</div>:<p className="bc-note">No shared birthdays today.</p>}</section>
 <section className="bc-panel"><h2><CalendarDays size={22}/> Birthday calendar</h2><div className="bc-filters" role="group" aria-label="Birthday calendar period">{[["upcoming","Next 30 days"],["month","This month"],["all","All birthdays"]].map(([k,label])=><button type="button" key={k} aria-pressed={filter===k} onClick={()=>setFilter(k)}>{label}</button>)}</div>{list.length?<ul className="bc-list">{list.map(b=><li id={"birthday-"+b.member} key={b.member}><span className="bc-date">{b.day}</span><div><Link href={"/members/"+b.member}>{b.name}</Link><small>{b.mine?"Your birthday · ":""}Next celebration: {displayDate(b.next_date)}</small></div></li>)}</ul>:<p className="bc-note">No shared birthdays in this view.</p>}</section>
 <section id="birthday-wishes" className="bc-panel"><h2><Gift size={22}/> My birthday wishes</h2><p>Private to you · latest 100 wishes</p>{data.wishes.length?<ul className="bc-list">{data.wishes.map(w=><li key={w.id}><span className="bc-reaction">{w.reaction}</span><div><strong>{w.name}</strong><small>{w.year} celebration</small>{w.message&&<p className="whitespace-pre-wrap">{w.message}</p>}</div></li>)}</ul>:<p className="bc-note">No birthday wishes received yet.</p>}</section></>}
 <BirthdayPreferences onChange={()=>void load()}/>
 </div>;
}
