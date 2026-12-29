import {cash,cashMovement,ledger,sign,sum,today,value,type Entry,type Snapshot} from "./ledger";
export function cashStatement(data:Snapshot,year:string,month:string,asOf=today()){
 const prefix=year+(month?"-"+month:""),end=month?new Date(Date.UTC(+year,+month,0)).toISOString().slice(0,10):year+"-12-31",cutoff=end<asOf?end:asOf;
 const corrected=ledger({...data,events:data.events.filter(e=>e.day<=cutoff||e.kind==="Reverse")}).live;
 const rows=corrected.filter(e=>e.day.startsWith(prefix)),opening=sum(corrected.filter(e=>e.day<prefix),cash),movement=cashMovement(rows);
 const amounts:[string,number][]=[["Opening cash",opening],...["Opening","Income","Payment","Interest","Expense","Refund","Investment","Redemption"].map((kind):[string,number]=>[kind==="Opening"?"Opening balance entered":kind,sum(rows.filter(e=>e.kind===kind),cash)]),["Closing cash",opening+movement.net]];
 return {prefix,cutoff,rows,opening,...movement,closing:opening+movement.net,amounts};
}
export function entryStatus(e:Entry,reversed:Set<number|null>){
 return e.kind==="Reverse"?"Reversal":reversed.has(e.seq)?"Reversed":"Posted";
}
export type LedgerFilters={q:string;from:string;to:string;kind:string;member:string;status:string};
export const emptyLedgerFilters:LedgerFilters={q:"",from:"",to:"",kind:"",member:"",status:""};
export const operatingCategories=["Operating income","Operating expenditure","Operating activity"];
function dateFilter(raw:unknown){if(typeof raw!=="string"||!/^\d{4}-\d{2}-\d{2}$/.test(raw))return "";const d=new Date(raw+"T00:00:00Z");return Number.isFinite(d.getTime())&&d.toISOString().slice(0,10)===raw?raw:"";}
export function ledgerFiltersFromQuery(query:Record<string,string|string[]|undefined>):LedgerFilters{
 const kind=typeof query.kind==="string"&&[...operatingCategories,"Opening","Income","Payment","Interest","Expense","Refund","Investment","Redemption","Dues","Levy","Reverse","Assign","Close"].includes(query.kind)?query.kind:"";
 const from=dateFilter(query.from),to=dateFilter(query.to);
 return {...emptyLedgerFilters,from,to,kind};
}
export function matchesLedgerKind(kind:string,entry:string){
 if(kind==="Operating income")return sign[entry]===1;
 if(kind==="Operating expenditure")return sign[entry]===-1;
 if(kind==="Operating activity")return sign[entry]===1||sign[entry]===-1;
 return !kind||kind===entry;
}
export function operatingLedgerHref(year:string,cutoff:string,grain:string,key:string|undefined,kind:string){
 let from=year+"-01-01",to=cutoff;
 if(key&&grain==="monthly"){from=key+"-01";const end=new Date(Date.UTC(+year,+key.slice(5,7),0)).toISOString().slice(0,10);to=end<cutoff?end:cutoff;}
 if(key&&grain==="quarterly"){const quarter=Number(key.slice(-1)),first=(quarter-1)*3+1;from=year+"-"+String(first).padStart(2,"0")+"-01";const end=new Date(Date.UTC(+year,quarter*3,0)).toISOString().slice(0,10);to=end<cutoff?end:cutoff;}
 return "/dashboard/finance/transactions?"+new URLSearchParams({kind,from,to}).toString();
}
export function filterLedger(data:Snapshot,audit:boolean,filters:LedgerFilters){
 const model=ledger(data);
 const rows=(audit?data.events:model.live).filter(e=>(!filters.from||e.day>=filters.from)&&(!filters.to||e.day<=filters.to)&&matchesLedgerKind(filters.kind,e.kind)&&(!filters.member||e.member===filters.member)&&(!filters.status||entryStatus(e,model.reversed)===filters.status)&&[e.seq,e.day,e.kind,e.note,e.person,e.author].join(" ").toLowerCase().includes(filters.q.trim().toLowerCase())).sort((a,b)=>audit?b.created_at.localeCompare(a.created_at)||b.seq-a.seq:b.day.localeCompare(a.day)||b.seq-a.seq);
 return {rows,reversed:model.reversed,...cashMovement(rows.filter(e=>!model.reversed.has(e.seq)&&e.kind!=="Reverse"))};
}
export function investmentPosition(data:Snapshot,asOf=today()){
 const model=ledger({...data,events:data.events.filter(e=>e.day<=asOf||e.kind==="Reverse")});
 const deadline=new Date(Date.parse(asOf+"T00:00:00Z")+30*86400000).toISOString().slice(0,10);
 const loans=model.loans.map(e=>({...e,state:e.balance<=0?"Redeemed":!e.maturity?"Maturity unavailable":e.maturity<=asOf?"Matured": "Active",soon:e.balance>0&&!!e.maturity&&e.maturity>asOf&&e.maturity<=deadline,linked:model.live.filter(x=>x.target===e.seq&&["Interest","Redemption"].includes(x.kind)).sort((a,b)=>b.day.localeCompare(a.day)||b.seq-a.seq)}));
 return {loans,principal:loans.reduce((n,e)=>n+e.balance,0),interest:loans.reduce((n,e)=>n+e.received,0),active:loans.filter(e=>e.state==="Active").length,soon:loans.filter(e=>e.soon).length,matured:loans.filter(e=>e.state==="Matured").length,original:loans.reduce((n,e)=>n+value(e),0)};
}
