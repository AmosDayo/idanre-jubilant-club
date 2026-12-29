"use client";
import {useState,useEffect,useRef,useCallback} from "react";
import Link from "next/link";
import {Bell,Mail,CheckCheck,Check,MailOpen,Search,Settings,CalendarDays,Wallet,UsersRound,Megaphone,ClipboardList,ShieldCheck,ArrowRight,RefreshCw,Inbox,Clock,SlidersHorizontal,Cake} from "lucide-react";
import {categories,priorities,presentation,dateGroup,filterNotices,pageSize,type Notice} from "@/lib/notification-centre.mjs";
import {createClient} from "@/lib/supabase/client";

const icons:Record<string,typeof Bell>={"Meetings & Events":CalendarDays,Finance:Wallet,Membership:UsersRound,Announcements:Megaphone,"Assigned Responsibilities":ClipboardList,"Account & Security":ShieldCheck,"Birthdays & Celebrations":Cake};
const groups=["Today","Yesterday","This week","Earlier"];
const fields="id,type,title,body,href,created_at,read_at";
const timeFormat=new Intl.DateTimeFormat("en-NG",{dateStyle:"medium",timeStyle:"short",timeZone:"Africa/Lagos"});
export default function NotificationsList({userId,initial,initialTotal,initialUnread}:{userId:string;initial:Notice[];initialTotal:number;initialUnread:number}){
 const [items,setItems]=useState(initial),[total,setTotal]=useState(initialTotal),[unread,setUnread]=useState(initialUnread);
 const [query,setQuery]=useState(""),[view,setView]=useState("all"),[category,setCategory]=useState("all"),[priority,setPriority]=useState("all");
 const [saving,setSaving]=useState(false),[loading,setLoading]=useState(false),[error,setError]=useState(""),[notice,setNotice]=useState("");
 const [connection,setConnection]=useState("Connecting");
 const loaded=useRef(Math.max(pageSize,initial.length)),busy=useRef(false),revision=useRef(0),mounted=useRef(false);
 const refresh=useCallback(async(target=loaded.current)=>{
   const rev=++revision.current,db=createClient();
   const counts=await Promise.all([
     db.from("notifications").select("id",{count:"exact",head:true}).eq("user_id",userId),
     db.from("notifications").select("id",{count:"exact",head:true}).eq("user_id",userId).is("read_at",null)
   ]);
   if(counts.some(r=>r.error))throw Error("Unable to refresh notification counts");
   const n=counts[0].count??0,rows:Notice[]=[];
   const end=Math.min(target,n);
   for(let offset=0;offset<end;offset+=pageSize){
     const r=await db.from("notifications").select(fields).eq("user_id",userId).order("created_at",{ascending:false}).order("id",{ascending:false}).range(offset,Math.min(end-1,offset+pageSize-1));
     if(r.error)throw r.error;
     rows.push(...(r.data||[]));
   }
   if(!mounted.current||rev!==revision.current)return;
   setItems(Array.from(new Map(rows.map(row=>[row.id,row])).values()));
   setTotal(n);setUnread(counts[1].count??0);
 },[userId]);
 useEffect(()=>{
   mounted.current=true;const db=createClient();
   const sync=()=>{if(!busy.current)void refresh().catch(()=>{if(mounted.current)setConnection("Refresh unavailable");});};
   const channel=db.channel("inbox-"+userId).on("postgres_changes",{event:"*",schema:"public",table:"notifications",filter:"user_id=eq."+userId},sync).subscribe(status=>{if(mounted.current)setConnection(status==="SUBSCRIBED"?"Live updates":status==="CHANNEL_ERROR"||status==="TIMED_OUT"?"Periodic refresh":"Connecting");});
   sync();const timer=setInterval(sync,30000);return()=>{mounted.current=false;++revision.current;clearInterval(timer);void db.removeChannel(channel);};
 },[userId,refresh]);
 const visible=filterNotices(items,{query,view,category,priority});
 const actionCount=items.filter(item=>presentation(item).priority==="Action notice"&&!item.read_at).length;
 const activeFilters=query.trim()!==""||view!=="all"||category!=="all"||priority!=="all";
 function reset(){setQuery("");setView("all");setCategory("all");setPriority("all");}
 async function loadMore(){
   if(busy.current)return;busy.current=true;setLoading(true);setError("");++revision.current;
   try{const target=Math.min(total,loaded.current+pageSize);await refresh(target);loaded.current=Math.max(pageSize,target);}catch{setError("Unable to load older notifications. Please try again.");}finally{busy.current=false;setLoading(false);}
 }
 async function manualRefresh(){
   if(busy.current)return;busy.current=true;setLoading(true);setError("");
   try{await refresh();setNotice("Notification centre refreshed.");}catch{setError("Unable to refresh notifications. Try again.");}finally{busy.current=false;setLoading(false);}
 }
 async function changeRead(ids:string[],read:boolean,all=false){
   if(busy.current||(!all&&!ids.length))return;
   busy.current=true;++revision.current;setSaving(true);setError("");setNotice("");
   try{
     const db=createClient(),readAt=read?new Date().toISOString():null;
     if(all){
       const result=await db.from("notifications").update({read_at:readAt}).eq("user_id",userId).is("read_at",null).lte("created_at",new Date().toISOString());
       if(result.error)throw result.error;
     }else{
       // Keep the PostgREST URL bounded even when many older pages are loaded.
       for(let offset=0;offset<ids.length;offset+=pageSize){
         let update=db.from("notifications").update({read_at:readAt}).eq("user_id",userId).in("id",ids.slice(offset,offset+pageSize));
         update=read?update.is("read_at",null):update.not("read_at","is",null);
         const result=await update;if(result.error)throw result.error;
       }
     }
     // Refresh the exact counts and all loaded pages after the mutation.
     await refresh();
     window.dispatchEvent(new Event("ijc-notifications-updated"));
     setNotice(all?"All existing unread notifications marked as read.":read?"Notification status updated.":"Marked as unread.");
   }catch{setError("Unable to update or refresh notification status. Please refresh and retry.");}finally{busy.current=false;setSaving(false);}
 }
 const disabled=saving||loading;
 return <div className="nc-shell">
   <header className="nc-hero">
     <div><span className="nc-kicker"><Bell size={16} aria-hidden="true"/> IDANRE JUBILANT CLUB</span><h1 id="notification-title" tabIndex={-1}>Notification Centre</h1><p>Stay informed, stay connected and take action on the updates that matter.</p><span className="nc-live"><i data-live={connection==="Live updates"}/>{connection}</span></div>
     <div className="nc-hero-actions"><button className="nc-button nc-primary" type="button" disabled={disabled||unread===0} onClick={()=>void changeRead([],true,true)}><CheckCheck size={18}/>Mark all as read</button><Link className="nc-button nc-hero-secondary" href="/dashboard/notifications/preferences"><Settings size={18}/>Preferences</Link></div>
   </header>
   <section className="nc-metrics" aria-label="Notification overview">
     {[{label:"Unread notices",value:unread,detail:"Across your inbox",Icon:Mail,tone:"success"},{label:"Unread action notices",value:actionCount,detail:"In loaded history · review latest status",Icon:Clock,tone:"warning"},{label:"Total notices",value:total,detail:"Your complete inbox",Icon:Bell,tone:"neutral"}].map(({label,value,detail,Icon,tone})=><article className="nc-metric" key={label} data-tone={tone}><span className="nc-icon"><Icon size={21}/></span><div><span>{label}</span><strong>{value.toLocaleString("en-NG")}</strong><small>{detail}</small></div></article>)}
   </section>
   <div className="nc-layout">
   <section className="nc-panel nc-inbox" aria-label="Notification inbox" aria-busy={disabled}>
     <div className="nc-panel-head"><div><span className="nc-overline">YOUR INBOX</span><h2>Club communications</h2><p>Read, review and open your club updates.</p></div><button className="nc-button nc-secondary nc-refresh" disabled={disabled} type="button" onClick={()=>void manualRefresh()} aria-label="Refresh notifications"><RefreshCw size={18}/><span>Refresh</span></button></div>
     <div className="nc-tabs" role="group" aria-label="Read status">{[["all","All notices"],["unread","Unread ("+unread+")"],["read","Read"]].map(([key,label])=><button key={key} type="button" aria-pressed={view===key} onClick={()=>setView(key)}>{label}</button>)}</div>
     <div className="nc-filters">
       <label className="nc-search"><Search size={18} aria-hidden="true"/><input type="search" aria-label="Search loaded notifications" placeholder="Search loaded notifications" value={query} onChange={e=>setQuery(e.target.value)}/></label>
       <label><span className="nc-overline"><SlidersHorizontal size={14}/> Category</span><select aria-label="Notification category" value={category} onChange={e=>setCategory(e.target.value)}><option value="all">All categories</option>{categories.map(c=><option key={c}>{c}</option>)}</select></label>
       <label><span className="nc-overline">Priority</span><select aria-label="Notification priority" value={priority} onChange={e=>setPriority(e.target.value)}><option value="all">All priorities</option>{priorities.map(p=><option key={p}>{p}</option>)}</select></label>
     </div>
     <div className="nc-results"><span role="status">{visible.length} matching · {items.length} of {total} loaded</span>{activeFilters&&<button className="nc-text-button" type="button" onClick={reset}>Clear filters</button>}</div>
     <div className="nc-bulk"><button className="nc-button nc-secondary" type="button" disabled={disabled||!visible.some(i=>!i.read_at)} onClick={()=>void changeRead(visible.filter(i=>!i.read_at).map(i=>i.id),true)}><Check size={16}/>Mark shown read</button><button className="nc-button nc-secondary" type="button" disabled={disabled||!visible.some(i=>i.read_at)} onClick={()=>void changeRead(visible.filter(i=>i.read_at).map(i=>i.id),false)}><Mail size={16}/>Mark shown unread</button></div>
     {error&&<p role="alert" className="nc-feedback" data-error="true">{error}</p>}{notice&&<p role="status" className="nc-feedback">{notice}</p>}
     {groups.map(group=>{const rows=visible.filter(item=>dateGroup(item.created_at)===group);return rows.length>0?<section className="nc-date-group" key={group} aria-label={group}><h3>{group}</h3><ol>{rows.map(item=>{const info=presentation(item),Icon=icons[info.category]||Bell;return <li key={item.id} className="nc-card" data-unread={!item.read_at} data-priority={info.priority}>
       <span className="nc-icon" data-category={info.category}><Icon size={21} aria-hidden="true"/></span>
       <div className="nc-card-content"><div className="nc-meta"><span>{info.category}</span>{info.priority!=="Informational"&&<span className="nc-priority" data-priority={info.priority}>{info.priority}</span>}<span className="nc-read-label" data-unread={!item.read_at}>{item.read_at?"Read":"Unread"}</span></div>
       <h4>{info.href?<Link href={info.href}>{item.title}</Link>:item.title}</h4><p>{item.body}</p>
       <time dateTime={item.created_at}>{timeFormat.format(new Date(item.created_at))} WAT</time>
       <div className="nc-card-actions">{info.href&&<Link href={info.href} className={"nc-button "+(info.priority==="Action notice"?"nc-primary":"nc-secondary")}>{info.label}<ArrowRight size={16}/></Link>}
       <button className="nc-text-button" type="button" disabled={disabled} onClick={()=>void changeRead([item.id],!item.read_at)}>{item.read_at?<Mail size={16}/>:<MailOpen size={16}/>}Mark as {item.read_at?"unread":"read"}</button></div></div>
       </li>;})}</ol></section>:null;})}
     {!visible.length&&<div className="nc-empty"><span className="nc-icon"><Inbox size={32}/></span><h3>{items.length?"No matching notices":"You’re all caught up"}</h3><p>{items.length?"Change your filters or load older notices to search more of your history.":"Meeting invitations, payment updates and club announcements will appear here."}</p>{activeFilters&&<button className="nc-button nc-secondary" type="button" onClick={reset}>Clear filters</button>}</div>}
     {items.length<total&&<div className="nc-load"><button className="nc-button nc-secondary" type="button" disabled={disabled} onClick={()=>void loadMore()}>{loading?"Loading…":"Load older notifications"}</button><p>Search and filters apply to loaded history. Load more to extend your results.</p></div>}
   </section>
   <aside className="nc-side"><section className="nc-panel"><span className="nc-icon"><SlidersHorizontal size={21}/></span><h2>Browse by category</h2><div className="nc-category-list">{categories.map(c=>{const Icon=icons[c]||Bell;return <button key={c} type="button" aria-pressed={category===c} onClick={()=>setCategory(category===c?"all":c)}><Icon size={17}/><span>{c}</span><b>{items.filter(i=>presentation(i).category===c&&!i.read_at).length}</b></button>;})}</div><p>Unread counts in loaded notices.</p></section>
   <section className="nc-panel"><span className="nc-icon"><ShieldCheck size={21}/></span><h2>Your communications</h2><p>Private details remain in your secure member portal. Manage email, device and WhatsApp delivery separately.</p><Link className="nc-button nc-secondary" href="/dashboard/notifications/preferences">Delivery preferences<ArrowRight size={16}/></Link><p>Action labels describe the notice, not whether an obligation is still outstanding. Open the linked record for its latest status.</p></section></aside>
   </div>
 </div>;
}
