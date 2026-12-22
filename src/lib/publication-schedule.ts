// Scheduled editorial publication uses Nigeria time, independent of the device timezone.
export function publicationDate(action:string, schedule:string, existing:string|null, now=Date.now()):string|null {
 if(action==="schedule"){
  if(!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(schedule))throw new Error("Invalid schedule");
  const date=new Date(schedule+":00+01:00");
  if(!Number.isFinite(date.getTime())||watDateTime(date.toISOString())!==schedule||date.getTime()<=now)throw new Error("Schedule must be in the future");
  return date.toISOString();
 }
 if(action==="true")return existing&&Date.parse(existing)<=now?existing:new Date(now).toISOString();
 return null;
}
export function publicationStatus(date:string|null,now=Date.now()){
 return !date?"Private draft":Date.parse(date)>now?"Scheduled":"Published";
}
export function watDateTime(date:string|null){
 if(!date)return "";
 const n=Date.parse(date);
 return Number.isFinite(n)?new Date(n+3600000).toISOString().slice(0,16):"";
}
