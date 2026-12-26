// Audio is never persisted. Only short, independent PCM sections are emitted.
class MeetingLiveProcessor extends AudioWorkletProcessor {
 constructor(){
  super();this.active=true;this.n=0;this.phase=0;this.sum=0;this.samples=0;this.part=new Int16Array(16000*10);this.total=0;this.energy=0;
  this.port.onmessage=e=>{if(e.data==="pause"){this.active=false;this.flush();}else if(e.data==="resume"){this.active=true;}else if(e.data==="stop"){this.active=false;this.flush();this.port.postMessage({kind:"stopped"});}};
 }
 flush(){
  if(!this.n)return;
  const pcm=this.part.slice(0,this.n),start=this.total-this.n,energy=this.energy/this.n;
  this.port.postMessage({kind:"part",pcm:pcm.buffer,offset:Math.floor(start/16000),duration:Math.ceil(this.n/16000),silent:energy<4},[pcm.buffer]);
  this.n=0;this.energy=0;
 }
 process(inputs){
  const ch=inputs[0]?.[0];if(!this.active||!ch)return true;
  for(let i=0;i<ch.length;i++){
   this.sum+=ch[i];this.samples++;this.phase+=16000;
   while(this.phase>=sampleRate){this.phase-=sampleRate;const x=Math.max(-1,Math.min(1,this.sum/Math.max(1,this.samples)));const s=Math.round(x*(x<0?32768:32767));this.part[this.n++]=s;this.energy+=s*s;this.total++;if(this.n===this.part.length)this.flush();this.sum=0;this.samples=0;}
  }
  return true;
 }
}
registerProcessor("meeting-live-processor",MeetingLiveProcessor);
