// Transcript display and exports preserve the original words and timestamp evidence.
export const meetingLanguages={en:"English",yo:"Yoruba",pcm:"Nigerian Pidgin",ha:"Hausa",ig:"Igbo",fr:"French",es:"Spanish",ar:"Arabic",pt:"Portuguese",sw:"Swahili"};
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
