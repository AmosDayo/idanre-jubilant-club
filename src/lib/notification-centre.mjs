// Presentation only: never used to determine delivery or access permissions.
export const categories=["Meetings & Events","Finance","Membership","Announcements","Assigned Responsibilities","Account & Security","Birthdays & Celebrations"];
export const priorities=["Action notice","Important","Informational"];
export const pageSize=40;
export function safeNoticeHref(href){
  if(typeof href!=="string"||!href.startsWith("/")||href.startsWith("//")||/[\x00-\x20\x7f\\]/.test(href))return null;
  try{const url=new URL(href,"https://club.invalid");return url.origin==="https://club.invalid"?href:null;}catch{return null;}
}
export function presentation(item){
  const rawHref=safeNoticeHref(item.href)||"", href=rawHref.replace(/^\/events\/([0-9a-f-]{36})$/i,"/events#event-$1"), title=String(item.title||"").toLowerCase(), type=String(item.type||"");
  let category="Announcements";
  if(type==="birthday"||type==="birthday_wish")return {category:"Birthdays & Celebrations",priority:"Informational",label:type==="birthday_wish"?"Read birthday wishes":"Celebrate with members",href};
  if(/^\/dashboard\/(?:payments|ledger|finance)(?:[/?#]|$)/.test(href)||/^\/admin\/(?:finance|payments)(?:[/?#]|$)/.test(href))category="Finance";
  else if(/^\/admin\/applications(?:[/?#]|$)/.test(href)||/membership (?:application|review|approved|status|suspended|rejected)|welcome to idanre jubilant club/.test(title))category="Membership";
  else if(/^\/(?:dashboard\/settings|admin-security|reset-password)(?:[/?#]|$)/.test(href)||/password|account security|sign-in alert|security alert/.test(title))category="Account & Security";
  else if(/action item|assigned (?:action|task)|responsibilit|task reminder/.test(title)||href==="/dashboard#meeting-actions")category="Assigned Responsibilities";
  else if(type.startsWith("event")||/^\/(?:events|dashboard\/office\/meetings)(?:[/?#]|$)/.test(href)||/\bmeeting\b/.test(title))category="Meetings & Events";
  const paymentAction=href.startsWith("/dashboard/payments?obligation=");
  const action=paymentAction||/payment reminder|outstanding (?:payment|balance|contribution)|action item reminder|assigned (?:action|task)|membership review briefing|meeting invitation|event invitation|rsvp required/.test(title)||type==="event";
  const priority=action?"Action notice":/cancelled|canceled|rejected|approved|recorded|security alert|refund|suspended|rescheduled/.test(title)||["event_cancelled","event_update"].includes(type)?"Important":"Informational";
  const label=paymentAction?"Pay now / Submit payment":category==="Finance"?"View financial update":category==="Meetings & Events"?"View meeting or event":category==="Membership"?"View membership details":category==="Assigned Responsibilities"?"Review responsibilities":category==="Account & Security"?"View account details":"Open update";
  return {category,priority,label,href};
}
const dateKey=value=>{
 const parts=new Intl.DateTimeFormat("en-GB",{timeZone:"Africa/Lagos",year:"numeric",month:"2-digit",day:"2-digit"}).formatToParts(new Date(value));
 const get=type=>parts.find(p=>p.type===type)?.value;
 return Date.UTC(Number(get("year")),Number(get("month"))-1,Number(get("day")));
};
export function dateGroup(value,now=Date.now()){
 const today=dateKey(now),day=dateKey(value),diff=(today-day)/86400000,weekday=(new Date(today).getUTCDay()+6)%7;
 return diff===0?"Today":diff===1?"Yesterday":diff>=0&&diff<=weekday?"This week":"Earlier";
}
export function filterNotices(items,{query="",view="all",category="all",priority="all"}={}){
 const needle=query.trim().toLowerCase();
 return items.filter(item=>{
   const info=presentation(item);
   return (view==="all"||(view==="unread"?!item.read_at:!!item.read_at))&&
     (category==="all"||info.category===category)&&(priority==="all"||info.priority===priority)&&
     (String(item.title)+" "+String(item.body)).toLowerCase().includes(needle);
 });
}
