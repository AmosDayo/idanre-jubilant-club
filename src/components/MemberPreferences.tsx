"use client";
import {useRef,useState} from "react";
import {createClient} from "@/lib/supabase/client";
import PreferenceSwitch from "./PreferenceSwitch";
type Privacy={share_avatar:boolean;share_bio:boolean;share_occupation:boolean};
const fields:[keyof Privacy,string,string][]=[["share_avatar","Profile photograph","Show my photo to eligible members."],["share_bio","Personal introduction","Share my short biography."],["share_occupation","Occupation","Show my profession in the directory."]];
export default function MemberPreferences({memberId,initial}:{memberId:string;initial:Privacy}){
 const [prefs,setPrefs]=useState(initial),[pending,setPending]=useState<keyof Privacy|null>(null),[feedback,setFeedback]=useState<{key:keyof Privacy;ok:boolean;text:string}|null>(null),lock=useRef(false);
 async function save(key:keyof Privacy,value:boolean){
  if(lock.current||value===prefs[key])return;lock.current=true;setPending(key);setFeedback(null);
  try{const db=createClient(),{data:{user},error}=await db.auth.getUser();if(error||user?.id!==memberId)throw Error();
   const r=await db.from("profiles").update({[key]:value}).eq("id",memberId).select(key).single();
   if(r.error||!r.data||typeof (r.data as unknown as Privacy)[key]!=="boolean")throw Error();
   const saved=(r.data as unknown as Privacy)[key];setPrefs(p=>({...p,[key]:saved}));setFeedback({key,ok:true,text:"Preference saved."});
  }catch{setFeedback({key,ok:false,text:"Could not confirm the save. Reopen this page before retrying."});}finally{lock.current=false;setPending(null);}
 }
 return <div className="prefs-controls">{fields.map(([key,label,description])=><PreferenceSwitch key={key} label={label} description={description} checked={prefs[key]} disabled={pending!==null} onChange={v=>void save(key,v)} status={pending===key?<p className="prefs-feedback" role="status">Saving…</p>:feedback?.key===key?<p className="prefs-feedback" role={feedback.ok?"status":"alert"}>{feedback.text}</p>:null}/>)}</div>;
}
