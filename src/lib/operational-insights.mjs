// Deterministic, read-only projections; input must already be authorised.
/** @param {{day:string,kind:string,amount:number}[]} rows @param {string} asOf @param {number} cashBalance */
export function cashScenario(rows,asOf,cashBalance){
 const year=Number(asOf.slice(0,4)),month=Number(asOf.slice(5,7));
 const key=offset=>new Date(Date.UTC(year,month-1+offset,1)).toISOString().slice(0,7);
 const history=[-3,-2,-1].map(offset=>({month:key(offset),income:0,expense:0}));
 const eligible=rows.filter(r=>r.day<=asOf&&["Income","Payment","Interest","Expense","Refund","Opening","Investment","Redemption"].includes(r.kind));
 if(!eligible.some(r=>r.day<=history[0].month+"-01"))return null;
 for(const r of eligible){
  const bucket=history.find(h=>h.month===r.day.slice(0,7));if(!bucket)continue;
  if(["Income","Payment","Interest"].includes(r.kind))bucket.income+=Math.round(r.amount*100);
  if(["Expense","Refund"].includes(r.kind))bucket.expense+=Math.round(r.amount*100);
 }
 const income=Math.round(history.reduce((s,h)=>s+h.income,0)/3),expense=Math.round(history.reduce((s,h)=>s+h.expense,0)/3);
 // Remaining days of the current month are intentionally excluded; this is
 // a next-three-full-month operating scenario from today's recorded cash.
 return {history,income,expense,rows:[1,2,3].map(n=>({month:key(n),base:cashBalance+n*(income-expense),downside:cashBalance+n*(Math.round(income*.8)-Math.round(expense*1.1))}))};
}
/** @param {{id:string,kind:string,stage:string,detail:string,day:string,response:string}[]} records @param {string} asOf */
export function projectWatch(records,asOf){
 return records.filter(r=>r.kind==="Project").map(r=>{
  const target=[...r.detail.matchAll(/^Target: (\d{4}-\d{2}-\d{2})$/gm)].at(-1)?.[1]??null;
  const raw=[...r.detail.matchAll(/^Progress: (\d{1,3})%$/gm)].at(-1)?.[1];
  const progress=raw!==undefined&&Number(raw)<=100?Number(raw):null;
  const closed=["Closed","Cancelled","Rejected","Completed","Resolved"].includes(r.stage);
  return {id:r.id,target,progress,closed,overdue:!closed&&target!==null&&target<asOf};
 });
}
/** @param {{id:string,kind:string,stage:string,detail:string,day:string,response:string}[]} records */
export function decisionRecords(records){
 return records.filter(r=>r.kind==="Meeting"&&r.stage==="Closed"&&r.response.trim()).sort((a,b)=>b.day.localeCompare(a.day)||a.id.localeCompare(b.id));
}
