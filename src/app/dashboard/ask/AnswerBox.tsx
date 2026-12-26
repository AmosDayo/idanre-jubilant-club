"use client";
import {useState,useRef,useEffect,useCallback,useMemo,type KeyboardEvent} from "react";
import Link from "next/link";
import {Copy,ArrowUp,ArrowUpRight,Info,ThumbsUp,ThumbsDown,RotateCcw,Trash2,Bookmark,Download,MessageSquarePlus,PanelLeftOpen,PanelLeftClose,X,Search,Pin,Pencil,Mic,Volume2,Share2,Paperclip,Square} from "lucide-react";
import ClubMark from "@/components/ClubMark";
import {createClient} from "@/lib/supabase/client";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import {historyTitle,cleanHistoryTurns,filterHistory} from "@/lib/jubilant-workspace.mjs";
import "./jubilant-ai.css";
type Turn={question:string;answer:string;topic?:string;href?:string;title?:string;retry?:boolean;stale?:boolean;context?:Record<string,string>;refs?:{title:string;href:string;excerpt:string}[];gap?:boolean;category?:string;chart?:{year:string;rows:{quarter:string;income:number;expenses:number}[]}};
type Mode="general"|"club";
type Saved={thread:string;mode:Mode;turns:Turn[];changed:string;title:string|null;pinned:boolean};
type SpeechResult={results:ArrayLike<ArrayLike<{transcript:string}>>};
type Recognition={lang:string;interimResults:boolean;onresult:((event:SpeechResult)=>void)|null;onerror:(()=>void)|null;onend:(()=>void)|null;start:()=>void;stop:()=>void;abort:()=>void};
type SpeechWindow=Window&{SpeechRecognition?:new()=>Recognition;webkitSpeechRecognition?:new()=>Recognition};
const empty=()=>({club:[],general:[]}) as Record<Mode,Turn[]>;

export default function AnswerBox({embedded=false,guest=false,roleName="",briefing=[]}:{embedded?:boolean;guest?:boolean;roleName?:string;briefing?:{label:string;count:number|null;href:string}[]}){
 const db=useMemo(()=>createClient(),[]);
 const externalConsent=useRef(false);
 const [showInfo,setShowInfo]=useState(false);
 const [mode,select]=useState<Mode>("club"),[threads,set]=useState<Record<Mode,Turn[]>>(empty),[draft,type]=useState(""),[busy,wait]=useState(false),[saving,setSaving]=useState(false),[lang,language]=useState("auto"),[saved,history]=useState<Saved[]>([]),[drawer,toggle]=useState(false),[wide,setWide]=useState(false),[name,identify]=useState(""),[ratings,rate]=useState<Record<string,string>>({}),[notice,say]=useState(""),[copied,copy]=useState(""),[query,setQuery]=useState(""),[rename,setRename]=useState<Saved|null>(null),[renameText,setRenameText]=useState(""),[autoSave,setAutoSave]=useState(false),[loadingHistory,setLoadingHistory]=useState(false),[canListen,setCanListen]=useState(false),[listening,setListening]=useState(false),[canSpeak,setCanSpeak]=useState(false),[canShare,setCanShare]=useState(false);
 const turns=threads[mode],club=mode==="club";
 useEffect(()=>{if(!notice)return;const timer=setTimeout(()=>say(""),6000);return()=>clearTimeout(timer);},[notice]);
 const input=useRef<HTMLTextAreaElement>(null),scroll=useRef<HTMLDivElement>(null),workspace=useRef<HTMLDivElement>(null),side=useRef<HTMLElement>(null),historyButton=useRef<HTMLButtonElement>(null),fileInput=useRef<HTMLInputElement>(null),recognition=useRef<Recognition|null>(null),threadIds=useRef<Partial<Record<Mode,string>>>({}),owner=useRef(""),sending=useRef(false),persisting=useRef(false),live=useRef(true);
 const historyOpen=drawer&&!guest,modal=historyOpen&&!wide;
 const loadHistory=useCallback(async()=>{
  if(guest)return;
  setLoadingHistory(true);
  const r=await db.from("jubilant_history").select("thread,mode,turns,changed,title,pinned").order("pinned",{ascending:false}).order("changed",{ascending:false}).limit(60);
  if(!live.current)return;
  setLoadingHistory(false);
  if(r.error){say("Saved conversations unavailable.");return;}
  history((r.data||[]) as Saved[]);
 },[db,guest]);
 useEffect(()=>{
  live.current=true;
  const media=window.matchMedia("(min-width:1200px)");
  const sync=()=>{const desktop=!embedded&&media.matches;setWide(desktop);toggle(desktop&&!guest);};
  sync();media.addEventListener("change",sync);
  const w=window as SpeechWindow;
  setCanListen(Boolean(w.SpeechRecognition||w.webkitSpeechRecognition));
  setCanSpeak("speechSynthesis" in window);
  setCanShare(typeof navigator.share==="function");
  if(!guest){
   void db.auth.getUser().then(async({data})=>{if(!data.user||!live.current)return;owner.current=data.user.id;const result=await db.from("profiles").select("full_name").eq("id",data.user.id).maybeSingle();if(live.current)identify(result.data?.full_name?.split(" ")[0]||"");});
   void loadHistory();
  }
  return()=>{live.current=false;media.removeEventListener("change",sync);recognition.current?.abort();};
 },[db,embedded,guest,loadHistory]);
 useEffect(()=>{
  if(embedded)return;
  const el=workspace.current;if(!el)return;
  const page=el.closest<HTMLElement>(".jai-page");if(!page)return;
  const viewport=window.visualViewport;
  let frame=0;
  const resize=()=>{
   cancelAnimationFrame(frame);frame=requestAnimationFrame(()=>{
    const mobile=window.matchMedia("(max-width:1049px)").matches;
    const keyboard=mobile&&window.innerHeight-(viewport?.height??window.innerHeight)>130;
    page.dataset.keyboard=String(keyboard);
    const dock=document.querySelector<HTMLElement>(".ijc-dock");
    const top=Math.max(0,page.getBoundingClientRect().top);
    const bottom=(viewport?.height??window.innerHeight)+(viewport?.offsetTop??0);
    const dockHeight=mobile&&!keyboard&&dock?dock.getBoundingClientRect().height:0;
    page.style.setProperty("--jai-height",Math.max(180,Math.floor(bottom-top-dockHeight))+"px");
   });
  };
  const observer=new ResizeObserver(resize);
  const nav=document.querySelector(".portal-bar");const dock=document.querySelector(".ijc-dock");
  if(nav)observer.observe(nav);if(dock)observer.observe(dock);
  resize();window.addEventListener("resize",resize);viewport?.addEventListener("resize",resize);viewport?.addEventListener("scroll",resize);
  return()=>{observer.disconnect();cancelAnimationFrame(frame);window.removeEventListener("resize",resize);viewport?.removeEventListener("resize",resize);viewport?.removeEventListener("scroll",resize);delete page.dataset.keyboard;page.style.removeProperty("--jai-height");};
 },[embedded]);
 useEffect(()=>{const n=scroll.current;if(n&&(turns.length||busy))n.scrollTop=n.scrollHeight;else if(n)n.scrollTop=0;},[turns,busy,mode]);
 useEffect(()=>{if(modal)side.current?.querySelector<HTMLElement>("input,button")?.focus();},[modal]);
 function closeHistory(){toggle(false);requestAnimationFrame(()=>historyButton.current?.focus());}
 function trap(e:KeyboardEvent<HTMLElement>){if(!modal)return;if(e.key==="Escape"){e.preventDefault();closeHistory();return;}if(e.key!=="Tab")return;const items=Array.from(side.current?.querySelectorAll<HTMLElement>("button:not([disabled]),input:not([disabled]),a[href]")||[]).filter(n=>n.getClientRects().length>0);if(!items.length)return;if(e.shiftKey&&document.activeElement===items[0]){e.preventDefault();items.at(-1)?.focus();}else if(!e.shiftKey&&document.activeElement===items.at(-1)){e.preventDefault();items[0].focus();}}
 function metric(subject:string,event_name:string){void db.rpc("jubilant_metric",{subject,event_name}).then(()=>{});}
 async function persist(next:Turn[],targetMode:Mode,announce=true){
  if(guest||persisting.current)return;
  const clean=cleanHistoryTurns(next,targetMode);
  if(!clean.length)return;
  persisting.current=true;setSaving(true);
  try{
   const id=threadIds.current[targetMode]||crypto.randomUUID();
   const {data}=await db.auth.getUser();
   if(!data.user||data.user.id!==owner.current)throw Error("Account changed");
   const changed=new Date().toISOString();
   // Upsert one stable owner/thread/mode; never store club-record answer text.
   const result=await db.from("jubilant_history").upsert({owner:data.user.id,thread:id,mode:targetMode,turns:clean,changed},{onConflict:"owner,thread,mode"}).select("thread,mode,turns,changed,title,pinned").single();
   if(result.error||!result.data)throw Error("Save failed");
   threadIds.current[targetMode]=id;
   const row=result.data as Saved;
   history(prev=>[row,...prev.filter(x=>x.thread!==id||x.mode!==targetMode)]);
   if(announce)say(targetMode==="club"?"Questions saved privately. Reopen for fresh answers.":"Conversation saved privately.");
  }catch{say("Could not save this conversation.");}
  finally{persisting.current=false;setSaving(false);}
 }
 function save(){void persist(turns,mode);}
 function openHistory(){setShowInfo(false);if(drawer){closeHistory();return;}toggle(true);void loadHistory();}
 function switchMode(value:Mode){if(sending.current||saving)return;select(value);type("");say("");if(!wide)toggle(false);}
 function newConversation(){if(sending.current||saving)return;if(turns.length&&!threadIds.current[mode]&&!window.confirm("Start a new conversation? Unsaved messages will be cleared."))return;delete threadIds.current[mode];set(prev=>({...prev,[mode]:[]}));type("");say("");rate({});if(!wide)closeHistory();requestAnimationFrame(()=>input.current?.focus());}
 function reopen(row:Saved){if(busy||saving)return;select(row.mode);threadIds.current[row.mode]=row.thread;set(prev=>({...prev,[row.mode]:row.mode==="club"?row.turns.map(t=>({question:t.question,topic:t.topic,context:t.context,answer:"",stale:true})):row.turns}));type("");say(row.mode==="club"?"Saved questions restored. Refresh any question for current records.":"Conversation restored.");rate({});if(!wide)closeHistory();}
 async function changeMetadata(row:Saved,patch:{title?:string;pinned?:boolean}){if(busy||saving)return;setSaving(true);try{const r=await db.from("jubilant_history").update(patch).eq("owner",owner.current).eq("thread",row.thread).eq("mode",row.mode).select("thread").single();if(r.error)throw Error();history(prev=>prev.map(x=>x.thread===row.thread&&x.mode===row.mode?{...x,...patch}:x));setRename(null);say("Conversation updated.");}catch{say("Could not update conversation.");}finally{setSaving(false);}}
 async function remove(row:Saved){if(busy||saving||!window.confirm("Delete this saved conversation?"))return;setSaving(true);try{const r=await db.from("jubilant_history").delete().eq("owner",owner.current).eq("thread",row.thread).eq("mode",row.mode).select("thread").single();if(r.error)throw Error();history(prev=>prev.filter(x=>x.thread!==row.thread||x.mode!==row.mode));if(threadIds.current[row.mode]===row.thread)delete threadIds.current[row.mode];say("Saved conversation deleted.");}catch{say("Could not delete conversation.");}finally{setSaving(false);}}
 async function send(raw:string,replace=false,prior?:Turn){
  const question=raw.trim();if(!question||question.length>1500||sending.current||persisting.current)return;
  if(!club&&!externalConsent.current){if(!window.confirm("General assistance uses an external AI service. Do not submit confidential club records. Continue?"))return;externalConsent.current=true;}
  sending.current=true;wait(true);say("");type("");if(input.current)input.current.style.height="auto";if(!wide)toggle(false);
  const before=replace?turns.slice(0,-1):turns,last=prior||before.at(-1);
  const body=club?{version:2,mode,question,topic:last?.topic,context:last?.context,language:lang}:{mode,question,language:lang,history:before.filter(t=>!t.retry&&!t.stale).slice(-4).flatMap(t=>[{role:"user",content:t.question},{role:"assistant",content:t.answer.slice(0,1000)}])};
  const pending={question,answer:""};
  const update=(t:Turn)=>{const next=[...before.slice(-29),t];set(prev=>({...prev,[mode]:next}));return next;};
  update(pending);
  try{
   const {data,error}=await db.functions.invoke(guest?"jubilant-public":"jubilant-chat",{body:{...body,guest}});
   if(error||typeof data?.answer!=="string")throw Error();
   const category=!club?"General":guest?"Public":/cash|register|report|investment|personal|outstanding|maturity/.test(data.topic)?"Finance":({meetings:"Meetings",accountability:"Membership",welfare:"Welfare",projects:"Projects",elections:"Elections",documents:"Documents"} as Record<string,string>)[data.topic]||"Other";
   metric(category,"question");if(!before.length&&!replace)metric(category,"conversation");if(data.gap||/^no matching|couldn.t find/i.test(data.answer))metric(category,"gap");
   if(data.retry)metric(category,/limit|wait/i.test(data.answer)?"limit":"unavailable");else if(!club)metric(category,"model");
   const next=update({...data,question,category});
   if(autoSave&&!guest&&!data.retry)await persist(next,mode,false);
  }catch{metric(club?"Other":"General","unavailable");update({...pending,answer:"I couldn’t verify a response. Check your connection and try again.",retry:true});}
  finally{sending.current=false;wait(false);}
 }
 function readAloud(answer:string){if(!canSpeak)return;const local=window.speechSynthesis.getVoices().find(v=>v.localService&&v.lang.toLowerCase().startsWith(lang==="yo"?"yo":"en"));if(club&&!local){say("A local voice is unavailable. Private club answers will not be sent to a speech service.");return;}window.speechSynthesis.cancel();const utterance=new SpeechSynthesisUtterance(answer.replace(/[*#`|]/g," "));if(local)utterance.voice=local;utterance.lang=lang==="yo"?"yo-NG":"en-NG";window.speechSynthesis.speak(utterance);}
 async function shareAnswer(answer:string){if(club&&!window.confirm("This may contain private club information. Share only with authorised recipients. Continue?"))return;try{await navigator.share({title:"Ask Jubilant",text:answer});}catch{say("Sharing cancelled or unavailable.");}}
 function dictate(){if(listening){recognition.current?.stop();return;}if(!window.confirm("Your browser may process speech using an external speech service. Do not dictate confidential club information. Continue?"))return;const w=window as SpeechWindow,Ctor=w.SpeechRecognition||w.webkitSpeechRecognition;if(!Ctor)return;try{const r=new Ctor();recognition.current=r;r.lang=lang==="yo"?"yo-NG":"en-NG";r.interimResults=false;r.onresult=e=>{const words=Array.from(e.results).map(row=>row[0]?.transcript||"").join(" ");type(prev=>(prev+" "+words).trim().slice(0,1500));};r.onerror=()=>{setListening(false);say("Microphone unavailable. You can type your question instead.");};r.onend=()=>setListening(false);r.start();setListening(true);}catch{setListening(false);say("Microphone unavailable.");}}
 async function attach(file:File|undefined){if(!file)return;if(club){say("Club records use approved Knowledge Centre sources. Switch to General assistance for non-confidential text.");return;}if(!/\.(txt|md|csv)$/i.test(file.name)||file.size>100000){say("Choose a non-confidential TXT, Markdown or CSV file under 100 KB.");return;}try{const content=(await file.text()).replaceAll("\u0000","").trim();if(!content){say("The selected file is empty.");return;}const addition="\n\nText from "+file.name.slice(0,60)+":\n"+content;const remaining=1500-draft.length;if(addition.length>remaining){say("The message limit is 1,500 characters. Attach a shorter excerpt or paste the relevant portion.");return;}type(prev=>(prev+addition).slice(0,1500));say("Text added to your draft. Review it before sending; general assistance uses an external service.");input.current?.focus();}catch{say("Could not read this file.");}}
 const filtered=filterHistory(saved,query);
 return <div ref={workspace} className={"j-chat jai-workspace "+(embedded?"jai-embedded":"j-standalone jai-premium")+(historyOpen?" jai-history-open":"")+(wide?" jai-wide":"")}>
  {historyOpen&&<><button type="button" className="jai-history-veil" aria-label="Close conversations" onClick={closeHistory} hidden={wide}/><aside ref={side} className="jai-sidebar" aria-label="Conversation history" role={modal?"dialog":undefined} aria-modal={modal?true:undefined} onKeyDown={trap}>
   <div className="jai-side-heading"><strong>Conversations</strong><button type="button" aria-label="Close conversation history" onClick={closeHistory}><X size={19}/></button></div>
   <button className="jai-new" type="button" disabled={busy||saving} onClick={newConversation}><MessageSquarePlus size={17}/> New conversation</button>
   <label className="jai-history-search"><Search size={16} aria-hidden="true"/><input aria-label="Search saved conversations" placeholder="Search conversations" value={query} onChange={e=>setQuery(e.target.value)}/></label>
   <label className="jai-autosave"><input type="checkbox" checked={autoSave} onChange={e=>{setAutoSave(e.target.checked);say(e.target.checked?"Automatic private saving is on for this session.":"Automatic saving is off.");}} disabled={busy||saving}/> Save chats automatically</label>
   <div className="jai-saved-list">
   {loadingHistory?<p role="status">Loading conversations…</p>:!filtered.length?<p>{query?"No matching conversations.":"No saved conversations yet."}</p>:filtered.map((row:Saved)=><div className={"jai-saved-row"+(threadIds.current[row.mode]===row.thread?" current":"")} key={row.mode+row.thread}>
    {rename?.thread===row.thread&&rename.mode===row.mode?<form onSubmit={e=>{e.preventDefault();if(renameText.trim())void changeMetadata(row,{title:renameText.trim().slice(0,120)});}}><input aria-label="Conversation title" value={renameText} maxLength={120} onChange={e=>setRenameText(e.target.value)} autoFocus/><button type="submit" disabled={saving||!renameText.trim()}>Save</button><button type="button" aria-label="Cancel rename" onClick={()=>setRename(null)}><X size={15}/></button></form>:<>
     <button type="button" className="jai-saved-title" disabled={busy||saving} onClick={()=>reopen(row)}><strong>{historyTitle(row)}</strong><small>{row.pinned?"Pinned · ":""}{row.mode==="club"?"Club":"General"} · {row.changed.slice(0,10)}</small></button>
     <div className="jai-saved-actions"><button type="button" aria-label={row.pinned?"Unpin conversation":"Pin conversation"} title={row.pinned?"Unpin":"Pin"} disabled={busy||saving} aria-pressed={row.pinned} onClick={()=>void changeMetadata(row,{pinned:!row.pinned})}><Pin size={15}/></button><button type="button" title="Rename" aria-label="Rename conversation" disabled={busy||saving} onClick={()=>{setRename(row);setRenameText(historyTitle(row));}}><Pencil size={15}/></button><button type="button" title="Delete" aria-label="Delete conversation" disabled={busy||saving} onClick={()=>void remove(row)}><Trash2 size={15}/></button></div>
    </>}
   </div>)}
   </div>
   <div className="jai-side-footer"><button type="button" onClick={()=>void loadHistory()} disabled={loadingHistory}><RotateCcw size={16}/> Refresh saved chats</button></div>
  </aside></>}
  <header className="jai-header" inert={modal}>
   {!guest&&<button type="button" ref={historyButton} title="Conversation history" aria-label={historyOpen?"Hide conversation history":"Show conversation history"} aria-expanded={historyOpen} onClick={openHistory}>{historyOpen?<PanelLeftClose size={21}/>:<PanelLeftOpen size={21}/>}</button>}
   <ClubMark size={36}/><div className="jai-heading"><h1>Ask Jubilant</h1></div>
   {!guest&&<button type="button" title="Save conversation" aria-label="Save conversation privately" disabled={busy||saving||!turns.length} onClick={save}><Bookmark size={19}/></button>}
   <button type="button" aria-label="Privacy and assistant information" title="Privacy and assistant information" aria-expanded={showInfo} onClick={()=>setShowInfo(v=>!v)}><Info size={19}/></button>
   <button type="button" title="New conversation" aria-label="New conversation" disabled={busy||saving} onClick={newConversation}><MessageSquarePlus size={21}/></button>
  </header>
  {showInfo&&<section className="jai-info-popover" role="region" aria-label="Assistant information"><div><strong>About Ask Jubilant</strong><button type="button" aria-label="Close information" onClick={()=>setShowInfo(false)}><X size={18}/></button></div><p>Club records use your existing permissions. General assistance uses an external AI service. Do not share confidential records. Verify important information. Saved club chats retain questions, not answers.</p>{club&&!guest&&roleName==="Admin"&&<Link href="/admin/knowledge">Knowledge Centre</Link>}</section>}
  <div ref={scroll} className="j-stream" role="log" aria-label="Conversation" inert={modal}>
   {!turns.length?<div className="j-welcome"><div className="jai-welcome-mark"><ClubMark size={66}/></div><h2>{name?"How can I help, "+name+"?":"How can I help you?"}</h2>{club&&!guest&&briefing.length>0&&<section className="panel p-4 mt-4 text-left" aria-label="Your current club briefing"><h3 className="font-semibold">Your club briefing</h3><p className="text-sm">Current authorised records, not generated estimates.</p>{briefing.map(item=><Link className="block py-2 underline" key={item.href} href={item.href}>{item.label}: {item.count??"Unavailable"}</Link>)}<button type="button" className="btn btn-outline mt-2" disabled={busy||saving} onClick={()=>void send("Show project progress")}>Ask about club projects</button></section>}
   </div>:(
          turns.map((t, i) => {
            const key = (threadIds.current[mode] || mode) + i + t.question;
            return (
              <div key={key} className="j-turn">
                <div className="j-prompt">{t.question}</div>
                {t.stale ? <div className="jai-stale"><p>Saved question — get a fresh answer from current club records.</p><button type="button" disabled={busy||saving} onClick={()=>void send(t.question,false,t)}><RotateCcw size={15}/> Refresh answer</button></div> : !t.answer ? (
                  <span className="thinking" role="status">Checking…</span>
                ) : (
                  <>
                    <div className="jai-answer-label"><ClubMark size={25}/><strong>Jubilant</strong><span>{club?"Club records":"General assistance"}</span></div>
                    <div className="j-response">
                      <ReactMarkdown remarkPlugins={[remarkGfm]} skipHtml
                        components={{ a: ({ children, href }) => <a href={href} rel="noreferrer noopener">{children}</a> }}>
                        {t.answer.replace(/^([ \t]*)[•●▪] +/gm, "$1- ")}
                      </ReactMarkdown>
                    </div>
                    {t.chart && <div className="jai-chart"><strong>Quarterly ledger performance · {t.chart.year}</strong>{t.chart.rows.map(r=>{const max=Math.max(1,...t.chart!.rows.flatMap(x=>[x.income,x.expenses]));return <div key={r.quarter} className="jai-quarter"><span>{r.quarter}</span><div><div className="jai-income" style={{width:100*r.income/max+"%"}}/><div className="jai-expense" style={{width:100*r.expenses/max+"%"}}/></div><small>₦{(r.income/100).toLocaleString("en-NG")} / ₦{(r.expenses/100).toLocaleString("en-NG")}</small></div>;})}<small>Green: income · Gold: expenses</small></div>}
                    {!!t.refs?.length&&<details className="jai-source-details"><summary>Sources</summary>{t.refs.map((r, k) => (
                      <blockquote key={k}>
                        {r.excerpt}
                        <a href={r.href} target="_blank" rel="noreferrer">
                          {r.title} ↗
                        </a>
                      </blockquote>
                    ))}</details>}
                    {t.href?.startsWith("/") && !t.href.startsWith("//") && (
                      <a href={t.href} target="_blank" rel="noreferrer">
                        Source: {t.title}
                        <ArrowUpRight size={14} />
                      </a>
                    )}
                    <div className="j-actions">
                      <button aria-label="Download response as text" title="Download response as text" onClick={()=>{const url=URL.createObjectURL(new Blob([t.question+"\n\n"+t.answer+"\n\n"+(t.refs||[]).map(r=>r.title+" — "+r.excerpt).join("\n")],{type:"text/plain;charset=utf-8"}));const a=document.createElement("a");a.href=url;a.download="jubilant-response.txt";a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}}><Download size={15}/></button>
                      <button
                        aria-label="Copy answer" title="Copy answer"
                        onClick={async () => {
                          try {
                            await navigator.clipboard.writeText(
                              [
                                t.answer,
                                ...(t.refs || []).map(
                                  (r) => r.excerpt + " — " + r.title,
                                ),
                              ].join("\n"),
                            );
                            copy(key);
                            setTimeout(() => copy(""), 1200);
                          } catch {
                            say("Select the answer to copy it.");
                          }
                        }}
                      >
                        {copied === key ? "Copied" : <Copy size={15} />}
                      </button>
                      {canSpeak&&<button type="button" title="Read answer aloud" aria-label="Read answer aloud" onClick={()=>readAloud(t.answer)}><Volume2 size={17}/></button>}
                      {canShare&&<button type="button" title="Share answer" aria-label="Share answer" onClick={()=>void shareAnswer(t.answer)}><Share2 size={17}/></button>}
                      {i === turns.length - 1 && (
                        <button
                          aria-label="Regenerate answer" title="Regenerate"
                          disabled={busy}
                          onClick={() => send(t.question, true)}
                        >
                          <RotateCcw size={15} />
                        </button>
                      )}
                      {(["helpful", "unhelpful"] as const).map((v) => (
                        <button
                          key={v}
                          disabled={!!ratings[key]}
                          aria-pressed={ratings[key] === v}
                          aria-label={v==="helpful"?"Helpful answer":"Unhelpful answer"} title={v}
                          onClick={() => {
                            rate({ ...ratings, [key]: v });
                            metric(t.category || "Other", v);
                          }}
                        >
                          {v === "helpful" ? (
                            <ThumbsUp size={15} />
                          ) : (
                            <ThumbsDown size={15} />
                          )}
                        </button>
                      ))}
                    </div>
                  </>
                )}
              </div>
            );
          })
        )}
      </div>

  <div className="j-bottom" inert={modal}>
   {notice&&<div className="jai-notice" role="status">{notice}<button type="button" aria-label="Dismiss status" onClick={()=>say("")}><X size={14}/></button></div>}
   <div className="j-meta jai-composer-options">
    <select aria-label="Conversation mode" value={mode} disabled={busy||saving} onChange={e=>switchMode(e.target.value as Mode)}><option value="club">{guest?"Club guide":"Club records"}</option><option value="general">General assistance</option></select>
    <select aria-label="Reply language" value={lang} onChange={e=>language(e.target.value)}><option value="auto">Auto</option><option value="en">English</option><option value="yo">Yorùbá</option><option value="pcm">Pidgin</option></select>
   </div>
   <form className="jai-compose" onSubmit={e=>{e.preventDefault();void send(draft);}}>
    <textarea ref={input} rows={1} aria-label="Ask a question" maxLength={1500} placeholder={club?"Ask about the club…":"Message Jubilant…"} value={draft} onKeyDown={e=>{if(e.key==="Enter"&&!e.shiftKey&&!e.nativeEvent.isComposing){e.preventDefault();void send(draft);}}} onChange={e=>{type(e.target.value);e.target.style.height="auto";e.target.style.height=Math.min(108,e.target.scrollHeight)+"px";}}/>
    <div className="jai-compose-actions"><input ref={fileInput} type="file" accept=".txt,.md,.csv" hidden onChange={e=>{void attach(e.target.files?.[0]);e.target.value="";}}/>
    {!club&&<button type="button" className="jai-compose-tool" title="Attach non-confidential text" aria-label="Attach text file" disabled={busy||saving} onClick={()=>fileInput.current?.click()}><Paperclip size={19}/></button>}
    {canListen&&<button type="button" className="jai-compose-tool" title={listening?"Stop dictation":"Dictate question"} aria-label={listening?"Stop dictation":"Dictate question"} aria-pressed={listening} disabled={busy||saving} onClick={dictate}>{listening?<Square size={18}/>:<Mic size={19}/>}</button>}
    <span className="jai-character-count">{draft.length>1350?draft.length+"/1500":""}</span><button type="submit" className="jai-send" disabled={busy||saving||!draft.trim()} aria-label="Send message"><ArrowUp size={22}/></button></div>
   </form>
  </div>
 </div>;
}
