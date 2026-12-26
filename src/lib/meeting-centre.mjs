/** @param {unknown} value @param {string} provider */
export function meetingUrl(value,provider){
 if(typeof value!=="string"||value.length>2048||!/^[\x21-\x7e]+$/.test(value)||/[<>"\\]/.test(value))return null;
 try{const u=new URL(value),host=u.hostname.toLowerCase();if(u.protocol!=="https:"||u.username||u.password||u.port||!/^([a-z0-9-]+\.)+[a-z]{2,}$/.test(host))return null;
 const allowed=provider==="Teams"?["teams.microsoft.com","teams.live.com"].includes(host):provider==="Zoom"?host==="zoom.us"||/^[a-z0-9-]+\.zoom\.us$/.test(host):provider==="Google Meet"?host==="meet.google.com":provider==="WhatsApp"?host==="call.whatsapp.com":provider==="Other";
 return allowed?u.href:null;}catch{return null;}
}
/** @param {{start_at:string,duration_minutes:number,started_at:string|null,ended_at:string|null,archived_at?:string|null,review_pending?:boolean}|null|undefined} schedule @param {string} stage @param {number} now */
export function meetingStatus(schedule,stage,now=Date.now()){
 if(stage==="Closed")return schedule?.archived_at?"Archived":"Published";
 if(!schedule)return "Legacy record";
 if(schedule.ended_at)return schedule.review_pending?"Minutes under review":"Minutes pending";
 if(schedule.started_at)return "In progress";
 const start=Date.parse(schedule.start_at);if(start>now)return "Scheduled";
 return start+schedule.duration_minutes*60000>now?"Due now":"Awaiting update";
}
/** @param {string} s */
const esc=s=>s.replace(/\\/g,"\\\\").replace(/\r\n|\r|\n/g,"\\n").replace(/;/g,"\\;").replace(/,/g,"\\,");
/** @param {{meeting_id:string,title:string,start_at:string,duration_minutes:number,venue:string}} meeting @param {string} origin @param {number} now */
export function meetingCalendar(meeting,origin,now=Date.now()){
 const start=Date.parse(meeting.start_at),stamp=t=>new Date(t).toISOString().replace(/[-:]/g,"").replace(/\.\d{3}Z$/,"Z");
 if(!Number.isFinite(start)||!Number.isInteger(meeting.duration_minutes)||meeting.duration_minutes<15||meeting.duration_minutes>540||!/^[a-f0-9-]{36}$/i.test(meeting.meeting_id))return "";
 const href=new URL("/dashboard/office/meetings/"+meeting.meeting_id,origin).href;
 return ["BEGIN:VCALENDAR","VERSION:2.0","PRODID:-//Idanre Jubilant Club//Meetings//EN","CALSCALE:GREGORIAN","BEGIN:VEVENT","UID:"+meeting.meeting_id+"@idanrejubilantclub","DTSTAMP:"+stamp(now),"DTSTART:"+stamp(start),"DTEND:"+stamp(start+meeting.duration_minutes*60000),"SUMMARY:"+esc(meeting.title),"LOCATION:"+esc(meeting.venue),"DESCRIPTION:"+esc("Open the secure club portal for meeting details: "+href),"URL:"+href,"END:VEVENT","END:VCALENDAR",""].join("\r\n");
}

/** @param {string} value @param {string} origin */
export function meetingMemberId(value,origin){
 const uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
 const raw=value.trim();if(uuid.test(raw))return raw.toLowerCase();
 try{const u=new URL(raw),expected=new URL(origin);if(u.origin!==expected.origin||u.username||u.password||u.search||u.hash)return null;const id=u.pathname.match(/^\/members\/([^/]+)$/)?.[1];return id&&uuid.test(id)?id.toLowerCase():null;}catch{return null;}
}
/** @param {string} value @param {number} now */
export function meetingCountdown(value,now=Date.now()){
 const diff=Date.parse(value)-now;if(!Number.isFinite(diff))return "";if(diff<=0)return "Scheduled start reached";
 const minutes=Math.ceil(diff/60000),days=Math.floor(minutes/1440),hours=Math.floor(minutes%1440/60),rest=minutes%60;
 return "Starts in "+[days?days+"d":"",hours?hours+"h":"",rest||(!days&&!hours)?rest+"m":""].filter(Boolean).join(" ");
}
