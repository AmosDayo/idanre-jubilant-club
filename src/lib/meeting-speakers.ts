type Utterance={start?:number;speaker?:number;transcript?:string};
export function formatSpeakerTranscript(data:{results?:{utterances?:Utterance[];channels?:{alternatives?:{transcript?:string}[]}[]}}):string{
 const lines=(data.results?.utterances||[]).flatMap(u=>{
 const words=typeof u.transcript==="string"?u.transcript.trim():"";if(!words)return [];
 const sec=typeof u.start==="number"&&Number.isFinite(u.start)?Math.max(0,Math.floor(u.start)):0;
 const label=typeof u.speaker==="number"&&Number.isInteger(u.speaker)&&u.speaker>=0?"Speaker "+(u.speaker+1)+" (unconfirmed): ":"";
 return ["["+Math.floor(sec/60)+":"+String(sec%60).padStart(2,"0")+"] "+label+words];
 });
 return lines.join("\n")||data.results?.channels?.[0]?.alternatives?.[0]?.transcript||"";
}
