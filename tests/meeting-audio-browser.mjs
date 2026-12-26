import assert from "node:assert/strict";
import {readFileSync,writeFileSync,mkdtempSync,rmSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {spawn,spawnSync} from "node:child_process";
import {pathToFileURL} from "node:url";
import {setTimeout as sleep} from "node:timers/promises";
import ts from "typescript";
// CI runner Chromium exercises actual browser Blob, WAV decoding and media APIs.
const chrome=process.env.CHROME_BIN||["google-chrome","chromium","chromium-browser"].find(x=>spawnSync(x,["--version"],{encoding:"utf8"}).status===0);
if(!chrome){console.log("Browser audio smoke test skipped: Chromium not installed.");process.exit(0);}
const compiled=ts.transpileModule(readFileSync("src/lib/meeting-audio.ts","utf8"),{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.ES2022}}).outputText.replace(/\bexport\s+(?=(?:async\s+)?function)/g,"");
const dir=mkdtempSync(join(tmpdir(),"ijc-audio-"));
try{
 const fixture=String.raw`
function makeWav(seconds,rate=8000,channels=1){
 const length=seconds*rate*channels*2,header=new ArrayBuffer(44),v=new DataView(header);
 const text=(at,s)=>{for(let i=0;i<s.length;i++)v.setUint8(at+i,s.charCodeAt(i));};
 text(0,"RIFF");v.setUint32(4,length+36,true);text(8,"WAVE");text(12,"fmt ");v.setUint32(16,16,true);v.setUint16(20,1,true);v.setUint16(22,channels,true);v.setUint32(24,rate,true);v.setUint32(28,rate*channels*2,true);v.setUint16(32,channels*2,true);v.setUint16(34,16,true);text(36,"data");v.setUint32(40,length,true);
 // Reuse a short PCM block instead of allocating an entire 90-minute recording.
 const block=new Uint8Array(rate*channels*2),samples=new Int16Array(block.buffer);for(let i=0;i<samples.length;i++)samples[i]=Math.round(1500*Math.sin(i/20));
 return new Blob([header,...Array.from({length:seconds},()=>block)],{type:"audio/wav"});
}
const check=(ok,message)=>{if(!ok)throw Error(message);};
async function test(){
 const original=makeWav(5400);
 const plan=await prepareMeetingAudio(original,5400);
 check(plan.count===12,"90 minute recording count");check(plan.duration===5400,"duration");
 let total=0;
 for(let i=0;i<plan.count;i++){const p=plan.part(i);check(p.offset===i*480,"offset");check(p.blob.size<26214400,"provider size");total+=p.duration;}
 check(total===5400,"complete duration");check(plan.part(11).duration===120,"last section");await plan.close();
 // Verify actual decoded samples and duration, not just file headers.
 const ctx=new AudioContext({sampleRate:8000});try{const audio=await ctx.decodeAudioData(await plan.part(11).blob.arrayBuffer());check(Math.abs(audio.duration-120)<.01,"last section plays");check(audio.getChannelData(0).some(x=>Math.abs(x)>.01),"audio samples");}finally{await ctx.close();}
 const fallback=await prepareMeetingAudio(makeWav(2,8000,2),2);
 try{check(fallback.count===1,"stereo decode");const probe=new AudioContext({sampleRate:16000});try{const decoded=await probe.decodeAudioData(await fallback.part(0).blob.arrayBuffer());check(decoded.numberOfChannels===1&&Math.abs(decoded.duration-2)<.01,"decoded fallback");}finally{await probe.close();}}finally{await fallback.close();}
 document.body.textContent="BROWSER_AUDIO_PASS";
}
test().catch(e=>{document.body.textContent="BROWSER_AUDIO_FAIL "+e.message;});
`;
 const file=join(dir,"test.html");writeFileSync(file,"<!doctype html><meta charset=utf-8><body>RUNNING<script type=module>"+compiled+"\n"+fixture+"</script>");
 // Use real elapsed time and CDP instead of --dump-dom virtual time, which
 // can finish before asynchronous decoding and Blob reads complete.
 const profile=join(dir,"profile"),browser=spawn(chrome,["--headless","--no-sandbox","--disable-dev-shm-usage","--mute-audio","--disable-background-timer-throttling","--autoplay-policy=no-user-gesture-required","--remote-debugging-port=0","--user-data-dir="+profile,"about:blank"],{stdio:"ignore"});
 let ws;
 try{
  const deadline=Date.now()+60000;let port="";
  while(!port&&Date.now()<deadline){try{port=readFileSync(join(profile,"DevToolsActivePort"),"utf8").split("\n")[0];}catch{await sleep(100);}}
  assert.ok(port,"Chromium debugging endpoint did not start");
  const pages=await (await fetch("http://127.0.0.1:"+port+"/json/list")).json(),page=pages.find(p=>p.type==="page");
  assert.ok(page?.webSocketDebuggerUrl,"Chromium page unavailable");
  ws=new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((resolve,reject)=>{ws.addEventListener("open",resolve,{once:true});ws.addEventListener("error",reject,{once:true});});
  let id=0;const pending=new Map();
  ws.addEventListener("message",e=>{const msg=JSON.parse(e.data);if(msg.id&&pending.has(msg.id)){const cb=pending.get(msg.id);pending.delete(msg.id);msg.error?cb.reject(Error(msg.error.message)):cb.resolve(msg.result);}});
  const call=(method,params={})=>new Promise((resolve,reject)=>{const n=++id;pending.set(n,{resolve,reject});ws.send(JSON.stringify({id:n,method,params}));});
  await call("Page.enable");await call("Runtime.enable");
  await call("Page.navigate",{url:pathToFileURL(file).href});
  let result="";
  while(Date.now()<deadline){
   const response=await call("Runtime.evaluate",{expression:"document.body?.firstChild?.nodeValue || document.body?.textContent || ''",returnByValue:true});
   result=String(response.result?.value||"");
   if(result.startsWith("BROWSER_AUDIO_PASS")||result.startsWith("BROWSER_AUDIO_FAIL"))break;
   await sleep(150);
  }
  assert.equal(result,"BROWSER_AUDIO_PASS",result||"Browser audio test timed out");
  console.log("Chromium actual audio decoding: 90-minute PCM segmentation and stereo fallback passed.");
 }finally{ws?.close();browser.kill();await Promise.race([new Promise(resolve=>browser.once("exit",resolve)),sleep(2000)]);}
}finally{try{rmSync(dir,{recursive:true,force:true,maxRetries:2,retryDelay:200});}catch(e){if(e.code!=="ENOTEMPTY"&&e.code!=="EBUSY")throw e;console.warn("Chromium still owns its temporary profile; the isolated CI runner will remove it.");}}
