// Calendar and presentation helpers; never an authorisation or attendance decision.
export function watDay(value){
 const date=new Date(value);
 if(!Number.isFinite(date.getTime()))return "";
 return new Date(date.getTime()+3600000).toISOString().slice(0,10);
}
export function moveMonth(month,offset){
 const match=/^(\d{4})-(0[1-9]|1[0-2])$/.exec(month);
 if(!match||!Number.isInteger(offset))return month;
 const date=new Date(month+"-01T12:00:00Z");date.setUTCMonth(date.getUTCMonth()+offset);
 return date.toISOString().slice(0,7);
}
export function calendarDays(month){
 if(!/^\d{4}-(0[1-9]|1[0-2])$/.test(month))return [];
 const start=new Date(month+"-01T12:00:00Z"),offset=(start.getUTCDay()+6)%7;
 const count=new Date(Date.UTC(start.getUTCFullYear(),start.getUTCMonth()+1,0)).getUTCDate();
 return [...Array(offset).fill(null),...Array.from({length:count},(_,i)=>month+"-"+String(i+1).padStart(2,"0"))];
}
export function visibleSchedule(events,meetings,{past=false,query="",month="",day="",now=Date.now()}={}){
 const term=query.trim().toLowerCase();
 return [...events.map(e=>({kind:"event",id:e.id,title:e.title,description:e.description,when:e.event_date,venue:e.venue})),...meetings.map(m=>({kind:"meeting",id:m.meeting_id,title:m.title,description:null,when:m.start_at,venue:m.venue,live:Boolean(m.started_at&&!m.ended_at)}))]
 .filter(item=>watDay(item.when)&& (past?Date.parse(item.when)<now&&!item.live:Date.parse(item.when)>=now||item.live) && (!month||watDay(item.when).startsWith(month+"-")) && (!day||watDay(item.when)===day) && [item.title,item.description,item.venue].join(" ").toLowerCase().includes(term))
 .sort((a,b)=>(past?-1:1)*(Date.parse(a.when)-Date.parse(b.when)||a.id.localeCompare(b.id)));
}
export function meetingSummaries(rows){
 return Array.isArray(rows)?rows.filter(m=>m&&m.can_participate===true&&m.confidential===false&&typeof m.meeting_id==="string"&&typeof m.title==="string"&&watDay(m.start_at)).map(m=>({meeting_id:m.meeting_id,title:m.title,start_at:m.start_at,venue:typeof m.venue==="string"?m.venue:"",started_at:m.started_at??null,ended_at:m.ended_at??null})): [];
}
export function safeResourceUrl(value){
 if(typeof value!=="string"||!value||/[\x00-\x20\x7f\\]/.test(value))return null;
 if(value.startsWith("/")&&!value.startsWith("//"))return value;
 try{const url=new URL(value);return url.protocol==="https:"&&!url.username&&!url.password?url.href:null;}catch{return null;}
}
export function archivePage(value,total,size){
 const parsed=Number(value),page=Number.isSafeInteger(parsed)&&parsed>0?parsed:1;
 return Math.min(page,Math.max(1,Math.ceil(total/size)));
}
