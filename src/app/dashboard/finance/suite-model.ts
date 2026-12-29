import {cash,cashMovement,ledger,sum,today,value,type Entry,type Snapshot} from "./ledger";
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
export function filterLedger(data:Snapshot,audit:boolean,filters:{q:string;from:string;to:string;kind:string;member:string;status:string}){
 const model=ledger(data);
 const rows=(audit?data.events:model.live).filter(e=>(!filters.from||e.day>=filters.from)&&(!filters.to||e.day<=filters.to)&&(!filters.kind||e.kind===filters.kind)&&(!filters.member||e.member===filters.member)&&(!filters.status||entryStatus(e,model.reversed)===filters.status)&&[e.seq,e.day,e.kind,e.note,e.person,e.author].join(" ").toLowerCase().includes(filters.q.trim().toLowerCase())).sort((a,b)=>audit?b.created_at.localeCompare(a.created_at)||b.seq-a.seq:b.day.localeCompare(a.day)||b.seq-a.seq);
 return {rows,reversed:model.reversed,...cashMovement(rows.filter(e=>!model.reversed.has(e.seq)&&e.kind!=="Reverse"))};
}
export function investmentPosition(data:Snapshot,asOf=today()){
 const model=ledger({...data,events:data.events.filter(e=>e.day<=asOf||e.kind==="Reverse")});
 const deadline=new Date(Date.parse(asOf+"T00:00:00Z")+30*86400000).toISOString().slice(0,10);
 const loans=model.loans.map(e=>({...e,state:e.balance<=0?"Redeemed":!e.maturity?"Maturity unavailable":e.maturity<=asOf?"Matured": "Active",soon:e.balance>0&&!!e.maturity&&e.maturity>asOf&&e.maturity<=deadline,linked:model.live.filter(x=>x.target===e.seq&&["Interest","Redemption"].includes(x.kind)).sort((a,b)=>b.day.localeCompare(a.day)||b.seq-a.seq)}));
 return {loans,principal:loans.reduce((n,e)=>n+e.balance,0),interest:loans.reduce((n,e)=>n+e.received,0),active:loans.filter(e=>e.state==="Active").length,soon:loans.filter(e=>e.soon).length,matured:loans.filter(e=>e.state==="Matured").length,original:loans.reduce((n,e)=>n+value(e),0)};
}
