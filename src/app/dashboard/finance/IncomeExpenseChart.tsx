"use client";
import {useState} from "react";
import {money} from "./ledger";
type Month={key:string;income:number;expense:number;net:number};
const names=["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];
const fmt=new Intl.NumberFormat("en-NG",{notation:"compact",maximumFractionDigits:1});
function niceStep(max:number){
 const raw=Math.max(1,max)/4, power=10**Math.floor(Math.log10(raw)), unit=raw/power;
 return Math.max(1,Math.ceil((unit<=1?1:unit<=2?2:unit<=2.5?2.5:unit<=5?5:10)*power));
}
export default function IncomeExpenseChart({months,year,selected,onSelect,currentMonth}:{months:Month[];year:string;selected:string;onSelect:(month:string)=>void;currentMonth:number}){
 const [focus,setFocus]=useState<number|null>(null);
 const chosen=selected?months.findIndex(m=>m.key.slice(5)===selected):-1;
 const active=focus??(chosen>=0?chosen:null);
 const detail=active===null?null:months[active];
 const min=Math.min(0,...months.flatMap(m=>[m.income,m.expense]));
 const max=Math.max(1,...months.flatMap(m=>[m.income,m.expense]));
 const step=niceStep(max-min), top=Math.max(step,Math.ceil(max/step)*step), bottom=Math.floor(min/step)*step, span=top-bottom;
 const zero=(0-bottom)/span*100, ticks=Array.from({length:Math.round(span/step)+1},(_,i)=>top-i*step);
 const axis=(v:number)=>"₦"+fmt.format(v/100);
 return <div className="fo-chart-v4" role="group" aria-label={"Monthly income and expenses, "+year}>
  <div className="fo-chart-head"><div className="fo-chart-legend"><span><i data-series="income"/>Income</span><span><i data-series="expense"/>Expenses</span></div><span className="fo-chart-unit">NGN · {year}</span></div>
  <div className="fo-chart-detail" aria-live="polite" aria-atomic="true">
   {detail&&active!==null?<><strong>{names[active]} {year}</strong><span>Income <b>{money(detail.income)}</b></span><span>Expenses <b>{money(detail.expense)}</b></span><span>Net <b>{money(detail.net)}</b></span></>:<span>Select or focus a month for exact amounts.</span>}
  </div>
  <div className="fo-chart-panels">
   {[0,6].map(offset=><div className="fo-chart-panel" key={offset}>
    <div className="fo-chart-axis" aria-hidden="true">{ticks.map(t=><span key={t} style={{top:((top-t)/span*100)+"%"}}>{axis(t)}</span>)}</div>
    <div className="fo-chart-area">
     <div className="fo-chart-grid" aria-hidden="true">{ticks.map(t=><i key={t} style={{top:((top-t)/span*100)+"%"}}/>)}</div>
     <div className="fo-chart-months">{months.slice(offset,offset+6).map((m,j)=>{const i=offset+j,disabled=i>=currentMonth, isSelected=selected===m.key.slice(5);
      return <button type="button" key={m.key} disabled={disabled} className="fo-chart-month" aria-label={names[i]+" income "+money(m.income)+", expenses "+money(m.expense)+", net "+money(m.net)} aria-pressed={isSelected} title={names[i]+": "+money(m.income)+" in / "+money(m.expense)+" out"} onMouseEnter={()=>setFocus(i)} onMouseLeave={()=>setFocus(null)} onFocus={()=>setFocus(i)} onBlur={()=>setFocus(null)} onClick={()=>onSelect(m.key.slice(5))}>
       <span className="fo-chart-bars" aria-hidden="true">{(["income","expense"] as const).map(k=><i key={k} data-series={k} style={{height:Math.abs(m[k])/span*100+"%",bottom:(m[k]<0?zero-Math.abs(m[k])/span*100:zero)+"%"}}/>)}</span><span className="fo-chart-label">{names[i]}</span>
      </button>
     })}</div>
    </div>
   </div>)}
  </div>
 </div>;
}
