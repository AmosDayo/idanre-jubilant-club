// Transcript display and exports preserve the original words and timestamp evidence.
export const meetingLanguages={en:"English",yo:"Yoruba",pcm:"Nigerian Pidgin",ha:"Hausa",ig:"Igbo",edo:"Edo (Bini)",efi:"Efik",ibb:"Ibibio",fuv:"Fulfulde",tiv:"Tiv",ijc:"Izon (Ijaw)",kr:"Kanuri",nupe:"Nupe",sw:"Swahili",am:"Amharic",so:"Somali",zu:"Zulu",xh:"Xhosa",af:"Afrikaans",tw:"Twi (Akan)",ee:"Ewe",wo:"Wolof",ln:"Lingala",rw:"Kinyarwanda",fr:"French",es:"Spanish",ar:"Arabic",pt:"Portuguese",de:"German",it:"Italian",nl:"Dutch",ru:"Russian",tr:"Turkish",hi:"Hindi",ur:"Urdu",bn:"Bengali",zh:"Chinese (Simplified)",ja:"Japanese",ko:"Korean",id:"Indonesian",ms:"Malay",vi:"Vietnamese",tl:"Filipino",el:"Greek",he:"Hebrew",pl:"Polish",uk:"Ukrainian",fa:"Persian",th:"Thai"};
export const MAX_MEETING_TEXT=200000;
export const TRANSLATION_CHUNK=4500;
export function transcriptBlocks(value){
 const lines=String(value||"").replace(/\r\n?/g,"\n").split("\n"),blocks=[];
 for(const line of lines){const text=line.trim();if(!text)continue;
  const stamp=text.match(/^\[(?:(\d+):)?(\d+):([0-5]\d)\]\s*(.*)$/);
  let time=null,words=text;
  if(stamp){time=Number(stamp[1]||0)*3600+Number(stamp[2])*60+Number(stamp[3]);words=stamp[4];}
  const speaker=words.match(/^([^:\n]{1,80}):\s+(.*)$/);
  const label=speaker?speaker[1]:"",content=speaker?speaker[2]:words;
  if(time===null&&!label&&blocks.length&&blocks.at(-1).time===null&&!blocks.at(-1).speaker){blocks.at(-1).text+="\n"+content;}
  else blocks.push({time,speaker:label,text:content});
 }
 return blocks;
}
export function meetingTime(seconds){const n=Math.max(0,Math.floor(seconds||0));return [Math.floor(n/3600),Math.floor(n%3600/60),n%60].map(v=>String(v).padStart(2,"0")).join(":");}
export function formatMeetingTranscript(value){return transcriptBlocks(value).map(b=>(b.time===null?"":"["+meetingTime(b.time)+"] ")+(b.speaker?b.speaker+": ":"")+b.text).join("\n\n");}
export function approximateSrt(value){
 const rows=transcriptBlocks(value).filter(b=>b.time!==null);
 if(!rows.length||rows.some((b,i)=>i>0&&b.time<rows[i-1].time))return "";
 const stamp=t=>meetingTime(t)+",000";
 return rows.map((b,i)=>[String(i+1),stamp(b.time)+" --> "+stamp(Math.max(b.time+1,rows[i+1]?.time??b.time+3)),(b.speaker?b.speaker+": ":"")+b.text].join("\n")).join("\n\n");
}
export function publishedStatus(value){return {published:"Automatically published to club members",minutes_queued:"Minutes generation queued",meeting_closed:"Meeting already closed; draft not published",manual_review_required:"Manual review required",authorisation_changed:"Officer authorisation changed"}[value]||"";}

export function splitMeetingText(value,limit=TRANSLATION_CHUNK){
 if(!Number.isInteger(limit)||limit<2)throw Error("Invalid chunk size");
 const source=String(value||"");if(source.length>MAX_MEETING_TEXT)throw Error("Text exceeds 200,000 characters");
 const parts=[];let at=0;
 while(at<source.length){let end=Math.min(source.length,at+limit);
  if(end<source.length){const cut=source.slice(at,end);const floor=Math.floor(limit*.65);const boundary=Math.max(cut.lastIndexOf("\n\n"),cut.lastIndexOf("\n"),cut.lastIndexOf(" "));if(boundary>=floor)end=at+boundary+1;
   if(/[\uD800-\uDBFF]/.test(source[end-1]||""))end--;
  }
  const part=source.slice(at,end);if(part.trim())parts.push(part);at=end;
 }
 return parts;
}
export function shiftTranscript(value,offset){
 return transcriptBlocks(value).map(b=>(b.time===null?"":"["+meetingTime(b.time+Math.max(0,offset||0))+"] ")+(b.speaker?b.speaker+": ":"")+b.text).join("\n\n");
}
export function audioSources(result){
 try{
  const items=result?.audio_parts?JSON.parse(result.audio_parts):result?.audio_path?[{path:result.audio_path,offset:Number(result.audio_offset||0),duration:Number(result.audio_duration||0)}]:[];
  return Array.isArray(items)?items.filter(x=>typeof x?.path==="string"&&Number.isFinite(x.offset)&&x.offset>=0&&Number.isFinite(x.duration)&&x.duration>=0).sort((a,b)=>a.offset-b.offset):[];
 }catch{return [];}
}
export function sourceForTime(items,seconds){
 return items.slice().reverse().find(p=>seconds>=p.offset&&(!p.duration||seconds<p.offset+p.duration))||null;
}

export function confirmedActionCandidates(text,people){
 const normal=s=>String(s||"").split(" · ")[0].normalize("NFKC").trim().toLowerCase().replace(/\s+/g," ");
 const out=[];
 for(const line of String(text||"").split(/\r?\n/)){
  const m=line.trim().replace(/^[-*•]\s*/,"").match(/^Task:\s*(.+?)\s*\|\s*Owner:\s*(.+?)\s*\|\s*Deadline:\s*(.+?)\s*$/i);
  if(!m)continue;
  const task=m[1].trim(),owner=m[2].trim(),raw=m[3].trim(),matches=people.filter(p=>normal(p.name)===normal(owner));
  const due=/^\d{4}-\d{2}-\d{2}$/.test(raw)&&!Number.isNaN(Date.parse(raw))&&new Date(raw).toISOString().slice(0,10)===raw?raw:null;
  if(matches.length!==1||task.length<3||task.length>1000||(!due&&!/^not recorded$/i.test(raw)))continue;
  const item={task,assignee:matches[0].id,name:matches[0].name,due_date:due};
  if(!out.some(x=>x.assignee===item.assignee&&x.task===item.task))out.push(item);
 }
 return out.slice(0,30);
}
