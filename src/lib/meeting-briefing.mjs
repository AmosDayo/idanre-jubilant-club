/** Only include the current agenda and prior shared published records. No cross-audience private historical content. */
export function briefingSources(meetingId,cases,schedules,actions){
 const current=cases.find(c=>c.id===meetingId&&c.kind==="Meeting");if(!current)return [];
 const map=new Map(schedules.map(s=>[s.meeting_id,s]));
 const sources=[{id:current.id,label:"Current agenda",day:current.day,text:String(current.detail||"").slice(0,1800)}];
 for(const c of cases.filter(c=>c.kind==="Meeting"&&c.id!==meetingId&&c.stage==="Closed"&&c.day<=current.day&&c.response&&c.confidential===false&&(!map.get(c.id)||map.get(c.id).confidential===false)).sort((a,b)=>b.day.localeCompare(a.day)).slice(0,3)){sources.push({id:c.id,label:"Published minutes",day:c.day,text:String(c.detail||"").slice(0,300)+"\n"+String(c.response).slice(0,1800)});}
 const allowed=new Set(sources.map(s=>s.id));for(const a of actions.filter(a=>a.status==="Pending"&&allowed.has(a.meeting_id)).slice(0,10)){sources.push({id:a.meeting_id,label:"Your pending action",day:a.due_date||"No deadline",text:String(a.task||"").slice(0,400)});}
 return sources;
}
