import Link from "next/link";
import {Cake,ArrowRight} from "lucide-react";
import {readCelebrations} from "@/lib/birthday-centre";
import "@/app/dashboard/community/celebrations.css";
export default function BirthdayDashboard({data,hasDate}:{data:unknown;hasDate:boolean}){
 const c=readCelebrations(data),items=c?.birthdays.filter(b=>b.next_date===c.today)||[],mine=items.some(b=>b.mine),others=items.filter(b=>!b.mine);
 if(!items.length&&hasDate)return null;
 return <section className="bc-dashboard" aria-label="Club celebrations">{mine&&<div className="bc-hero"><Cake size={32}/><div><span className="bc-kicker">A SPECIAL DAY TO CELEBRATE</span><h2>Happy birthday!</h2><p>The entire Idanre Jubilant Club family wishes you happiness, good health and many glorious years.</p></div></div>}{others.length>0&&<div className="bc-panel"><h2><Cake size={22}/> Today’s birthdays</h2><ul className="bc-list">{others.map(b=><li key={b.member}><Link href={"/dashboard/community#birthday-"+b.member}>{b.name} <ArrowRight size={15}/></Link></li>)}</ul></div>}{!hasDate&&<div className="bc-panel"><h2>Let us celebrate with you</h2><p>Add your birthday privately and review your sharing preference. Your birth year and age remain private.</p><Link href="/dashboard/settings#account-profile">Complete your profile <ArrowRight size={16}/></Link></div>}<Link className="bc-dashboard-link" href="/dashboard/community#birthdays">Birthdays &amp; celebrations <ArrowRight size={16}/></Link></section>;
}
