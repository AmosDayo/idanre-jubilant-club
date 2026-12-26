import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {liveWav,liveText,LIVE_MAX_PENDING} from "../src/lib/meeting-live.mjs";
const b=await liveWav(new Int16Array(160000).buffer).arrayBuffer(),v=new DataView(b);
assert.equal(b.byteLength,320044);assert.equal(v.getUint32(24,true),16000);assert.equal(v.getUint32(40,true),320000);
assert.equal(liveText([{seq:2,transcript:"B"},{seq:1,transcript:"A"}]),"A\n\nB");
assert.equal(LIVE_MAX_PENDING,6);
const read=p=>readFileSync(p,"utf8"),ui=read("src/components/MeetingRecorder.tsx"),live=read("src/components/MeetingLiveCapture.tsx"),api=read("src/app/api/meetings/live/route.ts"),sql=read("supabase/meeting_live_text.sql");
assert.doesNotMatch(ui+live,/\.storage\.from\(|indexedDB|persistChunk|MediaRecorder/);
assert.doesNotMatch(api,/\.storage\.from\(|\.upload\(/);
assert.match(api,/club_meeting_document_allowed/);assert.match(api,/club_reserve_live_section/);assert.match(api,/status:"complete"/);assert.match(sql,/enable row level security/);assert.match(sql,/meeting_recording_no_new_audio/);assert.match(sql,/source_language in \('en','yo','pcm'\)/);
assert.match(live,/Promise\.allSettled/);assert.match(live,/!gap.current&&complete/);assert.match(ui,/complete&&ok&&autoMinutes/);
console.log("Text-only live audio transport, language restriction, transcript persistence and interrupted-publication safeguards passed.");

// Exercise the actual worklet with 90 minutes of synthetic silence, without retaining audio.
import vm from "node:vm";
let Processor;const messages=[];class MockWorklet{constructor(){this.port={postMessage:(m)=>messages.push({kind:m.kind,offset:m.offset,duration:m.duration,silent:m.silent,bytes:m.pcm?.byteLength}),onmessage:null};}}
vm.runInNewContext(read("public/meeting-live-processor.js"),{AudioWorkletProcessor:MockWorklet,sampleRate:16000,registerProcessor:(_name,klass)=>{Processor=klass;},Int16Array,Math});
const processor=new Processor();const silence=new Float32Array(16000);for(let i=0;i<5400;i++)processor.process([[silence]]);
assert.equal(messages.length,540);assert.equal(messages[539].offset,5390);assert.equal(messages[539].duration,10);assert.ok(messages.every(x=>x.silent&&x.bytes===320000));
processor.port.onmessage({data:"pause"});processor.process([[silence]]);assert.equal(messages.length,540);processor.port.onmessage({data:"resume"});processor.process([[new Float32Array(16000).fill(.1)]]);processor.port.onmessage({data:"stop"});assert.equal(messages[540].duration,1);assert.equal(messages[540].silent,false);assert.equal(messages[541].kind,"stopped");console.log("90-minute live worklet synthetic input, pause/resume and flush verified.");
