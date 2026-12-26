"use client";
import {useEffect,useRef,useState} from "react";
import {Mic,Pause,Play,Square,Languages} from "lucide-react";
import {createClient} from "@/lib/supabase/client";
import {meetingLanguages,meetingTime} from "@/lib/meeting-studio.mjs";
import {liveWav,liveText,LIVE_MAX_PENDING,LIVE_MAX_SECONDS} from "@/lib/meeting-live.mjs";
type Row={seq:number;transcript:string|null;translation:string|null;status:string;offset_seconds?:number;session_id?:string;target_language?:string};
type Part={kind:string;pcm:ArrayBuffer;offset:number;duration:number;silent:boolean};
export default function MeetingLiveCapture({meetingId,consent,disabled,onActive,onFinish,onRecover}:{meetingId:string;consent:boolean;disabled:boolean;onActive:(v:boolean)=>void;onFinish:(text:string,complete:boolean)=>Promise<void>;onRecover:(text:string)=>void}){
 const [source,setSource]=useState("en"),[target,setTarget]=useState("yo"),[state,setState]=useState<"idle"|"starting"|"live"|"paused"|"stopping">("idle"),[elapsed,setElapsed]=useState(0),[rows,setRows]=useState<Row[]>([]),[notice,setNotice]=useState(""),[pending,setPending]=useState(0),[history,setHistory]=useState<Row[]>([]),[showHistory,setShowHistory]=useState(false),[diarize,setDiarize]=useState(false),[captureMode,setCaptureMode]=useState("microphone"),[tabSupported,setTabSupported]=useState(false);
 const ctx=useRef<AudioContext|null>(null),node=useRef<AudioWorkletNode|null>(null),stream=useRef<MediaStream|null>(null),display=useRef<MediaStream|null>(null),wake=useRef<WakeLockSentinel|null>(null),session=useRef(""),seq=useRef(0),results=useRef<Row[]>([]),inflight=useRef(new Set<Promise<void>>()),active=useRef(false),stopping=useRef(false),gap=useRef(false),mounted=useRef(true),endAck=useRef<(()=>void)|null>(null),startAt=useRef(0),starting=useRef(false),finishRef=useRef(onFinish);
 finishRef.current=onFinish;
 function release(){stream.current?.getTracks().forEach(t=>t.stop());stream.current=null;display.current?.getTracks().forEach(t=>t.stop());display.current=null;node.current?.disconnect();node.current=null;void ctx.current?.close().catch(()=>{});ctx.current=null;void wake.current?.release().catch(()=>{});wake.current=null;}
 function add(row:Row){results.current=[...results.current.filter(r=>r.seq!==row.seq),row].sort((a,b)=>a.seq-b.seq);if(mounted.current)setRows(results.current);}
 async function submit(part:Part,n:number){
  const form=new FormData();form.set("meetingId",meetingId);form.set("session",session.current);form.set("seq",String(n));form.set("offset",String(part.offset));form.set("duration",String(part.duration));form.set("source",source);form.set("target",target);form.set("consent","true");form.set("diarize",String(diarize&&source==="en"));form.set("audio",liveWav(part.pcm),"live-section.wav");
  try{const r=await fetch("/api/meetings/live",{method:"POST",body:form,signal:AbortSignal.timeout(57000)});const v=await r.json();if(!r.ok)throw Error();add({seq:n,status:"complete",transcript:v.transcript||"",translation:v.translation??null});if(v.translationPending&&mounted.current)setNotice("Some translations are unavailable. Original text is saved; translate it again after the meeting.");}
  catch{gap.current=true;add({seq:n,status:"failed",transcript:"["+meetingTime(part.offset)+"] [Speech not captured — review required]",translation:null});if(mounted.current)setNotice("A speech section was missed. No audio is retained for replay.");}
 }
 async function stop(complete:boolean){
  if(stopping.current||!active.current)return;stopping.current=true;setState("stopping");if(!complete)gap.current=true;
  const n=node.current;
  if(n)await new Promise<void>(resolve=>{const t=setTimeout(()=>{gap.current=true;endAck.current=null;resolve();},1500);endAck.current=()=>{clearTimeout(t);endAck.current=null;resolve();};n.port.postMessage("stop");});
  active.current=false;release();await Promise.allSettled([...inflight.current]);
  if(!mounted.current)return;
  try{await finishRef.current(liveText(results.current),!gap.current&&complete);}finally{if(mounted.current){setState("idle");onActive(false);}stopping.current=false;}
 }
 async function start(){
  if(!consent||disabled||active.current||stopping.current||starting.current)return;
  starting.current=true;setState("starting");onActive(true);
  setNotice("");setRows([]);results.current=[];gap.current=false;seq.current=0;session.current=crypto.randomUUID();setElapsed(0);
  try{
   if(!window.AudioWorkletNode||!navigator.mediaDevices)throw Error("Live audio is unavailable in this browser.");
   if(captureMode!=="microphone"){
    if(!navigator.mediaDevices.getDisplayMedia)throw Error("Conference tab audio is not supported on this device.");
    const shared=await navigator.mediaDevices.getDisplayMedia({video:{displaySurface:"browser"},audio:true,systemAudio:"exclude"} as DisplayMediaStreamOptions);
    if(!mounted.current){shared.getTracks().forEach(t=>t.stop());return;}display.current=shared;
    const surface=shared.getVideoTracks()[0]?.getSettings().displaySurface;
    if(surface&&surface!=="browser")throw Error("Choose only the conferencing browser tab, not a window or entire screen.");
    if(!shared.getAudioTracks().length)throw Error("No shared tab audio. Select the conference tab and enable Share tab audio.");
   }
   if(captureMode!=="tab"){
    if(!navigator.mediaDevices.getUserMedia)throw Error("Microphone unavailable.");
    const mic=await navigator.mediaDevices.getUserMedia({audio:{channelCount:1,echoCancellation:true,noiseSuppression:true}});if(!mounted.current){mic.getTracks().forEach(t=>t.stop());release();return;}stream.current=mic;
   }
   const tracks=[...(stream.current?.getAudioTracks()||[]),...(display.current?.getAudioTracks()||[])];if(!tracks.length||tracks.some(t=>t.readyState!=="live"))throw Error("Audio sharing ended before capture started.");
   const c=new AudioContext({sampleRate:16000});ctx.current=c;await c.audioWorklet.addModule("/meeting-live-processor.js");const work=new AudioWorkletNode(c,"meeting-live-processor",{numberOfInputs:1,numberOfOutputs:1,outputChannelCount:[1]}),mute=c.createGain();mute.gain.value=0;
   // Only audio tracks enter the worklet. Display video is never drawn, read, uploaded or saved.
   for(const track of tracks){const sourceNode=c.createMediaStreamSource(new MediaStream([track])),gain=c.createGain();gain.gain.value=tracks.length>1?0.5:1;sourceNode.connect(gain);gain.connect(work);}work.connect(mute);mute.connect(c.destination);node.current=work;
   work.port.onmessage=e=>{if(e.data.kind==="stopped"){endAck.current?.();return;}if(!active.current||e.data.kind!=="part")return;const part=e.data as Part;setElapsed(Math.max(0,part.offset+part.duration));if(part.silent){if(part.offset+part.duration>=LIVE_MAX_SECONDS)void stop(false);return;}const n=seq.current++;if(inflight.current.size>=LIVE_MAX_PENDING){gap.current=true;add({seq:n,status:"failed",transcript:"["+meetingTime(part.offset)+"] [Connection too slow — speech not captured]",translation:null});return;}const p=submit(part,n);inflight.current.add(p);setPending(inflight.current.size);void p.finally(()=>{inflight.current.delete(p);if(mounted.current)setPending(inflight.current.size);});if(part.offset+part.duration>=LIVE_MAX_SECONDS)void stop(false);};
   active.current=true;startAt.current=Date.now();await c.resume();setState("live");onActive(true);[...(stream.current?.getTracks()||[]),...(display.current?.getTracks()||[])].forEach(t=>t.addEventListener("ended",()=>{if(active.current)void stop(false);},{once:true}));try{const lock=await navigator.wakeLock?.request("screen");if(active.current)wake.current=lock||null;else await lock?.release();}catch{/* optional */}
  }catch(e){active.current=false;release();setState("idle");onActive(false);setNotice(e instanceof Error?e.message:"Microphone unavailable.");}finally{starting.current=false;}
 }
 useEffect(()=>{setTabSupported(!!navigator.mediaDevices?.getDisplayMedia);mounted.current=true;return()=>{mounted.current=false;active.current=false;release();};},[]);
 useEffect(()=>{const visible=async()=>{if(document.visibilityState==="visible"&&active.current){try{if(wake.current?.released||!wake.current){const lock=await navigator.wakeLock?.request("screen");if(active.current)wake.current=lock||null;else await lock?.release();}if(ctx.current?.state==="suspended")await ctx.current.resume();}catch{/* browser support varies */}}};document.addEventListener("visibilitychange",visible);return()=>document.removeEventListener("visibilitychange",visible);},[]);
 useEffect(()=>{if(state!=="live"&&state!=="paused")return;const t=setInterval(()=>{if(Date.now()-startAt.current>LIVE_MAX_SECONDS*1000)void stop(false);},1000);const warn=(e:BeforeUnloadEvent)=>{e.preventDefault();e.returnValue="";};window.addEventListener("beforeunload",warn);return()=>{clearInterval(t);window.removeEventListener("beforeunload",warn);};},[state]);
 async function loadHistory(){const r=await createClient().from("club_meeting_live_sections").select("session_id,seq,transcript,translation,status,offset_seconds,target_language").eq("meeting_id",meetingId).eq("status","complete").order("created_at",{ascending:false}).limit(1000);if(r.error)setNotice("Saved live sessions unavailable.");else setHistory(r.data||[]);}
 const sessions=[...new Set(history.map(r=>r.session_id))];
 return <section className="ms-section ms-live"><div className="ms-section-heading"><h4><Mic size={18}/> Live transcription &amp; translation</h4><span className="ms-state">{state==="live"?"Listening":state==="paused"?"Paused":state==="stopping"?"Finishing":state==="starting"?"Connecting":"Ready"}</span></div>
 <div className="ms-translation-controls"><label>Spoken language<select className="field" value={source} disabled={state!=="idle"} onChange={e=>setSource(e.target.value)}>{Object.entries(meetingLanguages).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></label><label>Caption language<select className="field" value={target} disabled={state!=="idle"} onChange={e=>setTarget(e.target.value)}>{Object.entries(meetingLanguages).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></label></div>
 {source==="en"&&<label className="ms-consent"><input type="checkbox" checked={diarize} disabled={state!=="idle"} onChange={e=>setDiarize(e.target.checked)}/> Optional English speaker separation (external speech provider). Labels are unconfirmed and section-specific, not identified people.</label>}
 <div className="ms-section"><label>Audio source<select className="field" value={captureMode} disabled={state!=="idle"} onChange={e=>setCaptureMode(e.target.value)}><option value="microphone">Microphone (physical meeting)</option>{tabSupported&&<><option value="tab">Conference browser tab audio</option><option value="mixed">Conference tab + microphone</option></>}</select></label>{captureMode!=="microphone"&&<p className="ms-small">With participant consent, select the Teams, Zoom or Meet browser tab in the browser sharing dialog and enable Share tab audio. Use headphones for mixed audio. No video is processed or stored; stop sharing to end capture. Browser and device support varies.</p>}{!tabSupported&&<p className="ms-small">Direct conference tab audio is not supported by this browser. Use microphone capture or a supported desktop browser.</p>}</div>
 <div className="ms-recorder"><div className="ms-time">{meetingTime(elapsed)}</div><div className="ms-record-buttons">{state==="starting"?<span role="status">Connecting audio source…</span>:state==="idle"?<button className="btn btn-primary" type="button" disabled={!consent||disabled} onClick={()=>void start()}><Mic size={18}/> Start live transcription</button>:<><button type="button" className="btn btn-outline" disabled={state==="stopping"} onClick={()=>{node.current?.port.postMessage(state==="live"?"pause":"resume");setState(state==="live"?"paused":"live");}}>{state==="live"?<Pause size={18}/>:<Play size={18}/>} {state==="live"?"Pause":"Resume"}</button><button type="button" className="ms-stop" disabled={state==="stopping"} onClick={()=>void stop(true)}><Square size={18}/> Stop</button></>}</div><p className="ms-small">{pending?pending+" speech sections processing":"Audio is processed temporarily, never saved by this app."}</p></div>
 {notice&&<p className="ms-notice" role="status">{notice}</p>}
 <div className="ms-live-columns"><div><h4>Original transcript</h4><div className="ms-transcript-list" role="log" aria-label="Live original transcript">{rows.length?rows.map(r=><p key={r.seq}>{r.transcript}</p>):<p>Waiting for speech…</p>}</div></div><div><h4><Languages size={16}/> {meetingLanguages[target as keyof typeof meetingLanguages]}</h4><div className="ms-transcript-list" role="log" aria-label="Live translated captions">{rows.length?rows.map(r=><p key={r.seq}>{r.translation??(r.transcript?"Translation unavailable":"")}</p>):<p>Translated captions appear as speech is processed.</p>}</div></div></div>
 <p className="ms-small">Keep this page open during the meeting. Captions arrive in short sections; network or provider delays may affect timing. Only text is saved. Missing speech cannot be replayed.</p>
 <button type="button" className="btn btn-outline" disabled={state!=="idle"} onClick={()=>{setShowHistory(v=>!v);if(!showHistory)void loadHistory();}}>{showHistory?"Hide saved sessions":"Recover saved live transcript"}</button>
 {showHistory&&sessions.map(s=>{const rs=history.filter(r=>r.session_id===s);return <div key={s} className="ms-job"><span>{rs.length} saved text sections</span><div className="ms-buttons"><button type="button" className="btn btn-outline" onClick={()=>onRecover(liveText(rs))}>Restore original text</button><button type="button" className="btn btn-outline" disabled={!rs.some(r=>r.translation)} onClick={()=>{setRows(rs.slice().sort((a,b)=>a.seq-b.seq));setTarget(rs[0]?.target_language||"yo");}}>View translated text</button></div></div>;})}
 </section>;
}
