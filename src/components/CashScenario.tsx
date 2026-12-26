"use client";
import {ledger,money,today,position,type Snapshot} from "@/app/dashboard/finance/ledger";
import {cashScenario} from "@/lib/operational-insights.mjs";
export default function CashScenario({data}:{data:Snapshot}){
 const asOf=today(),p=position(data,asOf.slice(0,4),"",asOf),forecast=cashScenario(ledger(data).live,asOf,p.cashBalance);
 return <section className="fo-box my-4" aria-labelledby="cash-scenario-title">
 <h3 id="cash-scenario-title">Three-month operating cash scenario</h3>
 <p className="fo-sub">{data.mode==="test"?"TEST DATA · ":""}Illustrative projection, not a budget or payment commitment. Uses corrected posted operating activity from the last three complete calendar months.</p>
 {!forecast?<p>Insufficient ledger history for a three-month projection.</p>:<>
 <p className="my-2">Starting recorded cash: <strong>{money(p.cashBalance)}</strong> · Average monthly income: {money(forecast.income)} · Average expenditure: {money(forecast.expense)}</p>
 <div className="overflow-x-auto"><table className="w-full text-sm"><thead><tr><th scope="col" className="text-left p-2">Month</th><th scope="col" className="text-right p-2">Base scenario</th><th scope="col" className="text-right p-2">Downside scenario</th></tr></thead><tbody>{forecast.rows.map(r=><tr key={r.month}><th scope="row" className="text-left p-2">{r.month}</th><td className="text-right p-2">{money(r.base)}</td><td className="text-right p-2">{money(r.downside)}</td></tr>)}</tbody></table></div>
 <p className="fo-sub">Downside assumes 20% less operating income and 10% more expenses. Both scenarios start from today’s cash and omit remaining current-month movements, future investment principal transfers, unposted obligations and exceptional items.</p>
 </>}
 </section>;
}
