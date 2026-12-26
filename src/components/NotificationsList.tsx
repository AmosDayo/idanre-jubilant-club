"use client";

import { useState,useEffect } from "react";
import Link from "next/link";
import { Check, Bell, Search, CalendarDays, Wallet } from "lucide-react";
import {noticeCategory} from "@/lib/notice-delivery.mjs";
import { createClient } from "@/lib/supabase/client";

type Notification = { id: string; title: string; body: string; href: string; created_at: string; read_at: string | null };

export default function NotificationsList({ userId, initial }: { userId: string; initial: Notification[] }) {
  const [items, setItems] = useState(initial);
  const [saving, setSaving] = useState(false);
  const [query, setQuery] = useState("");
  const [view, setView] = useState("all");
  const [category,setCategory]=useState("All categories");
  const [error, setError] = useState("");
  useEffect(()=>{if(!saving)setItems(initial);},[initial]);
  useEffect(()=>{const db=createClient();let active=true;async function refresh(){const r=await db.from("notifications").select("id,title,body,href,created_at,read_at").eq("user_id",userId).order("created_at",{ascending:false}).limit(100);if(active&&!r.error)setItems(r.data||[]);}
    const channel=db.channel("inbox-"+userId).on("postgres_changes",{event:"*",schema:"public",table:"notifications",filter:"user_id=eq."+userId},()=>void refresh()).subscribe();const timer=setInterval(()=>void refresh(),30000);return()=>{active=false;clearInterval(timer);void db.removeChannel(channel);};},[userId]);
  const unread = items.filter((item) => !item.read_at);
  const visible = items.filter(item => (category==="All categories"||noticeCategory(item.href,item.title)===category) && (view === "all" || (view === "unread" ? !item.read_at : !!item.read_at)) && (item.title + " " + item.body).toLowerCase().includes(query.trim().toLowerCase()));

  async function markRead(ids: string[]) {
    if (!ids.length) return;
    setSaving(true);
    setError("");
    const readAt = new Date().toISOString();
    try {
      const supabase = createClient();
      const { error: updateError } = await supabase.from("notifications").update({ read_at: readAt }).eq("user_id", userId).in("id", ids).is("read_at", null);
      if (updateError) throw updateError;
      setItems((current) => current.map((item) => ids.includes(item.id) && !item.read_at ? { ...item, read_at: readAt } : item));
    } catch (failure) {
      console.error("Unable to update notification status.", failure);
      setError("Notifications could not be marked as read.");
    } finally {
      setSaving(false);
    }
  }

  return <div>
    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-4">
      <p className="text-sm text-slate-600">{unread.length ? `${unread.length} unread notification${unread.length === 1 ? "" : "s"}` : "You’re all caught up."}</p>
      {unread.length > 0 && <button type="button" disabled={saving} onClick={() => void markRead(unread.map((item) => item.id))} className="btn btn-outline min-h-10 disabled:opacity-60"><Check size={16}/>Mark all read</button>}
    </div>
    {error && <p role="alert" className="mt-4 rounded-xl bg-red-50 p-3 text-sm text-red-700">{error}</p>}
    <div className="portal-filterbar my-4"><div className="portal-search-field"><Search size={18}/><input type="search" aria-label="Search notifications" placeholder="Search notifications" value={query} onChange={e=>setQuery(e.target.value)}/></div><select aria-label="Notification status" value={view} onChange={e=>setView(e.target.value)}><option value="all">All notifications</option><option value="unread">Unread</option><option value="read">Read</option></select><select aria-label="Notification category" value={category} onChange={e=>setCategory(e.target.value)}>{["All categories","Meetings","Finance","Club updates"].map(v=><option key={v}>{v}</option>)}</select><span className="portal-result-count">{visible.length} results</span></div><ol className="notification-cards">
      {visible.map((item) => <li key={item.id} className="notification-card" data-unread={!item.read_at}>
        <div className="flex items-start justify-between gap-4">
          <span className="notification-icon">{noticeCategory(item.href,item.title)==="Meetings"?<CalendarDays size={20}/>:noticeCategory(item.href,item.title)==="Finance"?<Wallet size={20}/>:<Bell size={20}/>}</span><div className="min-w-0 flex-1"><p className="text-xs uppercase tracking-wide font-semibold text-slate-500 mb-1">{noticeCategory(item.href,item.title)}</p><Link href={item.href} className="font-semibold text-[#102b3f] hover:text-[#075e4b] hover:underline">{item.title}</Link><p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-slate-700">{item.body}</p>{item.href.startsWith('/dashboard/payments?obligation=')?<Link href={item.href} className="btn btn-primary mt-3 inline-flex">Pay Now / Submit payment</Link>:noticeCategory(item.href,item.title)!=="Club updates"&&<Link href={item.href} className="btn btn-outline mt-3 inline-flex">{noticeCategory(item.href,item.title)==="Meetings"?"Open meeting details":"View financial update"}</Link>}<time dateTime={item.created_at} className="mt-2 block text-xs text-slate-600">{new Date(item.created_at).toLocaleString("en-NG", { dateStyle: "medium", timeStyle: "short", timeZone:"Africa/Lagos" })}</time>{!item.read_at && <button type="button" disabled={saving} onClick={() => void markRead([item.id])} className="mt-3 text-xs font-semibold text-[#075e4b] underline underline-offset-2 disabled:opacity-60">Mark as read</button>}</div>
          {!item.read_at && <span className="mt-1 h-2.5 w-2.5 shrink-0 rounded-full bg-[#075e4b]" aria-label="Unread notification"/>}
        </div>
      </li>)}
      {!visible.length && <li className="portal-empty"><Bell size={28}/><h3>{items.length ? "No matching notifications" : "You’re all caught up"}</h3><p>{items.length ? "Try changing your search or filter." : "Payment updates, reminders and club announcements will appear here."}</p></li>}
    </ol>
  </div>;
}
