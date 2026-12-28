"use client";
import {useState} from "react";
import {Wallet,ClipboardList,UsersRound,ShieldCheck,CalendarClock,Save,CheckCircle2,AlertCircle} from "lucide-react";
import {createClient} from "@/lib/supabase/client";

type Pref={dues_reminders:boolean;action_reminders:boolean;weekly_briefings:boolean};
const rules=[
  {key:"dues_reminders",category:"Finance",title:"Outstanding payment reminders",description:"Remind members with recorded outstanding balances to review their financial statements.",icon:Wallet},
  {key:"action_reminders",category:"Responsibilities",title:"Assigned action reminders",description:"Remind members about assigned action items that require their attention.",icon:ClipboardList},
  {key:"weekly_briefings",category:"Membership",title:"Membership review briefings",description:"Summarise pending membership applications for administrator review.",icon:UsersRound},
] as const;

export default function NoticePreferences({initial}:{initial:Pref}){
  const [value,set]=useState(initial),[busy,wait]=useState(false),[notice,say]=useState<{ok:boolean;text:string}|null>(null);
  const [saved,setSaved]=useState(initial);
  const enabled=rules.filter(rule=>value[rule.key]).length;
  const dirty=rules.some(rule=>value[rule.key]!==saved[rule.key]);
  async function save(){
    wait(true);say(null);
    try{
      const r=await createClient().from("club_notice_preferences").update(value).eq("id",true).select("id").single();
      if(r.error)throw r.error;
      setSaved(value);
      say({ok:true,text:"Notification preferences saved."});
    }catch{say({ok:false,text:"Unable to save preferences. Please retry."});}
    finally{wait(false);}
  }
  return <section className="ac-notice-settings" aria-label="Optional notification preferences">
    <div className="ac-notice-overview">
      <div className="ac-notice-overview-copy"><span className="ac-eyebrow">Optional communications</span><h3>Choose which reminders to send</h3><p>Manage automated reminder rules. Essential confirmations are protected, and changes apply only after saving.</p></div>
      <div className="ac-notice-selection" role="status"><span className="ac-notice-selection-number">{enabled}<small> / {rules.length}</small></span><span>Rules selected</span><div className="ac-notice-progress" aria-hidden="true">{rules.map(rule=><span key={rule.key} data-enabled={value[rule.key]}/>)}</div></div>
    </div>
    <div className="ac-notice-grid">
      {rules.map(({key,category,title,description,icon:Icon})=><article key={key} className="ac-notice-card" data-enabled={value[key]}>
        <div className="ac-notice-card-top"><span className="ac-notice-icon"><Icon size={22} aria-hidden="true"/></span><span className="ac-notice-category">{category}</span></div>
        <div className="ac-notice-copy"><h4 id={key+"-title"}>{title}</h4><p id={key+"-description"}>{description}</p></div>
        <div className="ac-notice-card-footer"><span className="ac-notice-state" data-enabled={value[key]}><i aria-hidden="true"/>{value[key]?"Enabled":"Disabled"}</span><label className="ac-notice-toggle"><span className="sr-only">Toggle {title}</span><input type="checkbox" role="switch" aria-labelledby={key+"-title"} aria-describedby={key+"-description"} checked={value[key]} disabled={busy} onChange={e=>{const checked=e.target.checked;set(old=>({...old,[key]:checked}));say(null);}}/></label></div>
      </article>)}
    </div>
    <aside className="ac-notice-policy" aria-label="Notification delivery policy">
      <div><span className="ac-notice-policy-icon"><ShieldCheck size={21} aria-hidden="true"/></span><div><strong>Essential confirmations remain enabled</strong><p>Ledger and membership confirmations are unaffected by these optional rules.</p></div></div>
      <div><span className="ac-notice-policy-icon"><CalendarClock size={21} aria-hidden="true"/></span><div><strong>Weekly delivery limit</strong><p>Optional notices are delivered at most once per week.</p></div></div>
    </aside>
    <div className="ac-notice-save"><div className="ac-notice-save-copy"><strong>Notification preferences</strong>{notice?<p role="status" data-success={notice.ok}>{notice.ok?<CheckCircle2 size={16}/>:<AlertCircle size={16}/>} {notice.text}</p>:<p>{dirty?"Unsaved changes — save to apply to future automated notices.":"Your saved rules are up to date."}</p>}</div><button type="button" className="ac-notice-save-button" disabled={busy||!dirty} onClick={()=>void save()}><Save size={17} aria-hidden="true"/>{busy?"Saving…":"Save preferences"}</button></div>
  </section>;
}
