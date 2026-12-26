export type RecordingPart={path:string;offset:number;duration:number;expected?:number};
const SEGMENT_SECONDS=480,RATE=16000,MAX_BYTES=100*1024*1024;
export function recordingGroup(parts:RecordingPart[],path:string){
 const name=path.split("/").at(-1)||"",match=name.match(/^(studio-[a-f0-9-]{36})-\d{6}-\d{3}-\d{2}\.wav$/);
 return match?parts.filter(p=>p.path.split("/").at(-1)?.startsWith(match[1]+"-")).sort((a,b)=>a.offset-b.offset):[];
}
export function archivedParts(meetingId:string,names:string[]):RecordingPart[]{
 return names.flatMap(name=>{const match=name.match(/^studio-[a-f0-9-]{36}-(\d{6})-(\d{3})-(\d{2})\.wav$/);return match?[{path:meetingId+"/"+name,offset:Number(match[1]),duration:Number(match[2]),expected:Number(match[3])}]:[];});
}
function wavHeader(bytes:number,rate:number){
 const b=new ArrayBuffer(44),v=new DataView(b),text=(at:number,s:string)=>{for(let i=0;i<s.length;i++)v.setUint8(at+i,s.charCodeAt(i));};
 text(0,"RIFF");v.setUint32(4,bytes+36,true);text(8,"WAVE");text(12,"fmt ");v.setUint32(16,16,true);v.setUint16(20,1,true);v.setUint16(22,1,true);v.setUint32(24,rate,true);v.setUint32(28,rate*2,true);v.setUint16(32,2,true);v.setUint16(34,16,true);text(36,"data");v.setUint32(40,bytes,true);return b;
}
type AudioPlan={duration:number;count:number;part:(index:number)=>{blob:Blob;offset:number;duration:number};close:()=>Promise<void>};
async function directWav(blob:Blob):Promise<AudioPlan|null>{
 const b=await blob.slice(0,65536).arrayBuffer(),v=new DataView(b),tag=(p:number)=>String.fromCharCode(...new Uint8Array(b,p,4));
 if(b.byteLength<44||tag(0)!=="RIFF"||tag(8)!=="WAVE")return null;
 let rate=0,format=false,dataAt=0,dataBytes=0;
 for(let p=12;p+8<=b.byteLength;){const name=tag(p),size=v.getUint32(p+4,true);if(name==="fmt "&&size>=16&&p+24<=b.byteLength){rate=v.getUint32(p+12,true);format=v.getUint16(p+8,true)===1&&v.getUint16(p+10,true)===1&&v.getUint16(p+20,true)===2&&v.getUint16(p+22,true)===16&&rate>=8000&&rate<=24000;}
  if(name==="data"){dataAt=p+8;dataBytes=size;break;}p+=8+size+(size%2);}
 if(!format||!dataAt||!dataBytes||dataBytes%2||dataAt+dataBytes>blob.size)return null;
 const duration=dataBytes/(rate*2);if(duration>5400)throw Error("Recordings support up to 90 minutes.");
 const count=Math.ceil(duration/SEGMENT_SECONDS);
 return {duration,count,part(index){if(index<0||index>=count)throw Error("Invalid section");const offset=index*SEGMENT_SECONDS,start=offset*rate*2,n=Math.min(SEGMENT_SECONDS*rate*2,dataBytes-start);return {blob:new Blob([wavHeader(n,rate),blob.slice(dataAt+start,dataAt+start+n)],{type:"audio/wav"}),offset,duration:Math.ceil(n/(rate*2))};},close:async()=>{}};
}
// PCM WAV can be split with bounded memory. Compressed audio is decoded once;
// only one encoded section is constructed at a time and uploaded before the next.
export async function prepareMeetingAudio(blob:Blob,knownDuration=0):Promise<AudioPlan>{
 if(blob.size>MAX_BYTES)throw Error("Recordings must be under 100 MB.");
 const direct=await directWav(blob);if(direct)return direct;
 const device=navigator as Navigator&{deviceMemory?:number};
 if(device.deviceMemory&&device.deviceMemory<=2&&(knownDuration>1800||blob.size>25*1024*1024))throw Error("This device has limited memory. Use a mono PCM WAV or shorter audio files to avoid losing your work.");
 const ctx=new AudioContext({sampleRate:RATE});
 try{
  const buffer=await ctx.decodeAudioData(await blob.arrayBuffer());
  if(!Number.isFinite(buffer.duration)||buffer.duration<=0||buffer.duration>5400)throw Error("Segmented recordings support up to 90 minutes.");
  const count=Math.ceil(buffer.duration/SEGMENT_SECONDS);
  return {duration:buffer.duration,count,part(index){
   if(index<0||index>=count)throw Error("Invalid section");const offset=index*SEGMENT_SECONDS,duration=Math.min(SEGMENT_SECONDS,buffer.duration-offset),n=Math.ceil(duration*RATE),out=new ArrayBuffer(n*2),v=new DataView(out),ratio=buffer.sampleRate/RATE;
   const channels=Array.from({length:buffer.numberOfChannels},(_,i)=>buffer.getChannelData(i));
   for(let i=0;i<n;i++){const position=(offset*RATE+i)*ratio,lo=Math.floor(position),fraction=position-lo;let sample=0;for(const ch of channels)sample+=(ch[lo]||0)*(1-fraction)+(ch[lo+1]||0)*fraction;const x=Math.max(-1,Math.min(1,sample/channels.length));v.setInt16(i*2,x<0?Math.round(x*32768):Math.round(x*32767),true);}
   return {blob:new Blob([wavHeader(n*2,RATE),out],{type:"audio/wav"}),offset,duration:Math.ceil(duration)};
  },close:()=>ctx.close().catch(()=>{})};
 }catch(e){await ctx.close().catch(()=>{});throw e;}
}
export async function recordingDuration(blob:Blob):Promise<number>{
 const url=URL.createObjectURL(blob),audio=document.createElement("audio");
 try{return await new Promise<number>(resolve=>{let done=false;const finish=(v:number)=>{if(done)return;done=true;clearTimeout(timer);audio.onloadedmetadata=null;audio.onerror=null;resolve(v);};const timer=setTimeout(()=>finish(0),2500);audio.onloadedmetadata=()=>finish(Number.isFinite(audio.duration)?audio.duration:0);audio.onerror=()=>finish(0);audio.preload="metadata";audio.src=url;});}
 finally{audio.removeAttribute("src");audio.load();URL.revokeObjectURL(url);}
}
export async function recoveryCapacity(){
 try{const estimate=await navigator.storage?.estimate();if(typeof estimate?.quota==="number"&&typeof estimate.usage==="number")return Math.max(0,estimate.quota-estimate.usage);}catch{/* quota unknown */}return null;
}
