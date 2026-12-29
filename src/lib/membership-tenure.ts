export type Tenure={years:number;months:number;days:number};
const DAY=86400000;
function dateOnly(s:string|null|undefined):Date|null{
 if(!s||!/^\d{4}-\d{2}-\d{2}$/.test(s))return null;
 const d=new Date(s+"T00:00:00Z");
 return Number.isFinite(d.getTime())&&d.toISOString().slice(0,10)===s?d:null;
}
function addMonths(start:Date,n:number){
 const d=new Date(start.getTime()),day=start.getUTCDate();
 d.setUTCDate(1);d.setUTCMonth(d.getUTCMonth()+n);
 const last=new Date(d.getTime());last.setUTCMonth(last.getUTCMonth()+1);last.setUTCDate(0);
 d.setUTCDate(Math.min(day,last.getUTCDate()));return d;
}
// Whole calendar months from the original joining date, clamped at month-end.
// Remaining days are UTC date-only differences; caller supplies the WAT calendar date.
export function membershipTenure(joined:string|null|undefined,asOf:string):Tenure|null{
 const start=dateOnly(joined),end=dateOnly(asOf);
 if(!start||!end||start>end)return null;
 let months=(end.getUTCFullYear()-start.getUTCFullYear())*12+end.getUTCMonth()-start.getUTCMonth();
 if(addMonths(start,months)>end)months--;
 const anchor=addMonths(start,months);
 return {years:Math.floor(months/12),months:months%12,days:Math.round((end.getTime()-anchor.getTime())/DAY)};
}
export function formatMembershipTenure(t:Tenure|null){
 if(!t)return "Not recorded";
 return [[t.years,"year"],[t.months,"month"],[t.days,"day"]].map(([n,u])=>n+" "+u+(n===1?"":"s")).join(", ");
}
