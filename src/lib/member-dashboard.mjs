// Presentation helpers. Permissions and the financial ledger remain authoritative.
export function outstandingForMember(bills,memberId){
 if(!Array.isArray(bills))return null;
 const rows=bills.filter(b=>b.id===memberId);
 if(rows.some(b=>!Number.isSafeInteger(b.due)||!Number.isSafeInteger(b.paid)))return null;
 const total=rows.reduce((sum,b)=>sum+Math.max(0,b.due-b.paid),0);
 return Number.isSafeInteger(total)?total:null;
}
export function combinedPending(personal,meeting){
 return personal?.error||meeting?.error||!Number.isSafeInteger(personal?.count)||!Number.isSafeInteger(meeting?.count)?null:personal.count+meeting.count;
}
export function nextMemberMeeting(rows,now=Date.now()){
 if(!Array.isArray(rows))return null;
 const allowed=rows.filter(s=>s&&s.stage==="Open"&&s.can_participate===true&&!s.ended_at&&Number.isFinite(Date.parse(s.start_at))&&(s.started_at||Date.parse(s.start_at)+s.duration_minutes*60000>now)).sort((a,b)=>Date.parse(a.start_at)-Date.parse(b.start_at));
 return allowed.find(s=>s.started_at)||allowed[0]||null;
}
export function dateParts(value){
 const date=new Date(value),options={timeZone:"Africa/Lagos"};
 return {day:date.toLocaleDateString("en-NG",{...options,day:"2-digit"}),month:date.toLocaleDateString("en-NG",{...options,month:"short"}),date:date.toLocaleDateString("en-NG",{...options,weekday:"short",day:"numeric",month:"short",year:"numeric"}),time:date.toLocaleTimeString("en-NG",{...options,hour:"numeric",minute:"2-digit"})+" WAT"};
}
