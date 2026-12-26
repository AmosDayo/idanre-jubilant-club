export type RecordingPart={path:string;offset:number;duration:number;expected?:number};
const SEGMENT_SECONDS=480, RATE=16000, MAX_BYTES=100*1024*1024;
export function recordingGroup(parts:RecordingPart[],path:string){
 const name=path.split("/").at(-1)||"";
 const match=name.match(/^(studio-[a-f0-9-]{36})-\d{6}-\d{3}-\d{2}\.wav$/);
 if(!match)return [];
 return parts.filter(p=>p.path.split("/").at(-1)?.startsWith(match[1]+"-")).sort((a,b)=>a.offset-b.offset);
}
export function archivedParts(meetingId:string,names:string[]):RecordingPart[]{
 return names.flatMap(name=>{const match=name.match(/^studio-[a-f0-9-]{36}-(\d{6})-(\d{3})-(\d{2})\.wav$/);return match?[{path:meetingId+"/"+name,offset:Number(match[1]),duration:Number(match[2]),expected:Number(match[3])}]:[];});
}
function wav(samples:Float32Array){
 const bytes=new ArrayBuffer(44+samples.length*2),view=new DataView(bytes);
 const text=(at:number,s:string)=>{for(let i=0;i<s.length;i++)view.setUint8(at+i,s.charCodeAt(i));};
 text(0,"RIFF");view.setUint32(4,bytes.byteLength-8,true);text(8,"WAVE");text(12,"fmt ");view.setUint32(16,16,true);view.setUint16(20,1,true);view.setUint16(22,1,true);view.setUint32(24,RATE,true);view.setUint32(28,RATE*2,true);view.setUint16(32,2,true);view.setUint16(34,16,true);text(36,"data");view.setUint32(40,samples.length*2,true);
 for(let i=0;i<samples.length;i++){const x=Math.max(-1,Math.min(1,samples[i]));view.setInt16(44+i*2,x<0?Math.round(x*32768):Math.round(x*32767),true);}
 return new Blob([bytes],{type:"audio/wav"});
}
// Decode containers before segmenting. Raw byte slicing would produce invalid audio files.
export async function segmentMeetingAudio(blob:Blob):Promise<{blob:Blob;offset:number;duration:number}[]>{
 if(blob.size>MAX_BYTES)throw Error("Recordings must be under 100 MB.");
 const ctx=new AudioContext({sampleRate:RATE});
 try{
  const buffer=await ctx.decodeAudioData(await blob.arrayBuffer());
  if(!Number.isFinite(buffer.duration)||buffer.duration<=0||buffer.duration>5400)throw Error("Segmented recordings support up to 90 minutes.");
  const result=[];
  for(let offset=0;offset<buffer.duration;offset+=SEGMENT_SECONDS){
   const duration=Math.min(SEGMENT_SECONDS,buffer.duration-offset),count=Math.ceil(duration*RATE),samples=new Float32Array(count),ratio=buffer.sampleRate/RATE;
   for(let c=0;c<buffer.numberOfChannels;c++){const channel=buffer.getChannelData(c);for(let i=0;i<count;i++){const position=(offset*RATE+i)*ratio,lo=Math.floor(position),fraction=position-lo;const value=(channel[lo]||0)*(1-fraction)+(channel[lo+1]||0)*fraction;samples[i]+=value/buffer.numberOfChannels;}}
   result.push({blob:wav(samples),offset,duration:Math.ceil(duration)});
  }
  return result;
 }finally{await ctx.close().catch(()=>{});}
}
export async function recordingDuration(blob:Blob):Promise<number>{
 const url=URL.createObjectURL(blob),audio=document.createElement("audio");
 try{return await new Promise<number>(resolve=>{let done=false;const finish=(v:number)=>{if(done)return;done=true;clearTimeout(timer);audio.onloadedmetadata=null;audio.onerror=null;resolve(v);};const timer=setTimeout(()=>finish(0),2500);audio.onloadedmetadata=()=>finish(Number.isFinite(audio.duration)?audio.duration:0);audio.onerror=()=>finish(0);audio.preload="metadata";audio.src=url;});}
 finally{audio.removeAttribute("src");audio.load();URL.revokeObjectURL(url);}
}
