"use client";
import {useCallback,useEffect,useMemo,useState,type FormEvent} from "react";
import {createClient} from "@/lib/supabase/client";
import {today} from "@/app/dashboard/finance/ledger";
import {confirmedActionCandidates} from "@/lib/meeting-studio.mjs";
type Task={id:string;meeting_id:string;assignee:string;task:string;due_date:string|null;status:string};
type Person={id:string;name:string};
export default function MeetingActions({meetingId,closed=false,suggestions="",memberId}:{meetingId?:string;closed?:boolean;suggestions?:string;memberId?:string}){
 const db=useMemo(()=>createClient(),[]),[tasks,setTasks]=useState<Task[]>([]),[people,setPeople]=useState<Person[]>([]),[task,setTask]=useState(""),[assignee,setAssignee]=useState(""),[due,setDue]=useState(""),[busy,setBusy]=useState(false),[notice,setNotice]=useState("");
 const candidates=confirmedActionCandidates(suggestions,people).filter(item=>!tasks.some(t=>t.assignee===item.assignee&&t.task===item.task));
 const [reviewBatch,setReviewBatch]=useState(false),[filter,setFilter]=useState("Pending");
 const officer=Boolean(meetingId),load=useCallback(async()=>{let q=db.from("club_meeting_actions").select("id,meeting_id,assignee,task,due_date,status").order("status",{ascending:false}).order("due_date",{ascending:true,nullsFirst:false}).order("created_at",{ascending:false}).limit(100);if(meetingId)q=q.eq("meeting_id",meetingId);else if(memberId)q=q.eq("assignee",memberId);else return;
 const result=await q;if(result.error){setNotice("Meeting actions unavailable.");return;}setTasks(result.data||[]);
 if(meetingId){const roster=await db.rpc("club_roster");if(!roster.error&&Array.isArray(roster.data))setPeople(roster.data as Person[]);}
 },[db,meetingId,memberId]);
 useEffect(()=>{void load();},[load]);
 async function assign(e:FormEvent){e.preventDefault();if(!meetingId||!closed||busy||!task.trim()||!assignee)return;setBusy(true);setNotice("");try{const r=await db.rpc("club_assign_meeting_action",{p_meeting:meetingId,p_assignee:assignee,p_task:task.trim(),p_due:due||null});if(r.error)throw Error();setTask("");setAssignee("");setDue("");setNotice("Action assigned. The member has been notified.");await load();}catch{setNotice("Assignment unavailable. Confirm published minutes and an eligible member.");}finally{setBusy(false);}}
 async function assignBatch(){if(!meetingId||!closed||busy||!reviewBatch||!candidates.length)return;setBusy(true);try{const r=await db.rpc("club_assign_meeting_actions",{p_meeting:meetingId,p_items:candidates.map(({assignee,task,due_date}:{assignee:string;task:string;due_date:string|null})=>({assignee,task,due_date}))});if(r.error)throw Error();setReviewBatch(false);setNotice("Confirmed actions assigned and notifications created.");await load();}catch{setNotice("Batch assignment was not completed. Review member eligibility.");}finally{setBusy(false);}}
 async function status(id:string,value:string){if(busy)return;setBusy(true);try{const r=await db.rpc("club_update_meeting_action",{p_id:id,p_status:value});if(r.error)throw Error();await load();setNotice("Action updated.");}catch{setNotice("Unable to update action.");}finally{setBusy(false);}}
 if(!officer&&!tasks.length&&!notice)return null;
 const date=today(),visibleTasks=tasks.filter(t=>filter==="All"||t.status===filter||(filter==="Overdue"&&t.status==="Pending"&&Boolean(t.due_date&&t.due_date<date)));
 const options=suggestions.split(/\r?\n/).map(s=>s.replace(/^[-*•]\s*/,"").trim()).filter(s=>s.length>=3&&s.length<=1000).slice(0,40);
 return <section id={officer?undefined:"meeting-actions"} className={officer?"ms-action-tracker":"panel p-4 my-4"} aria-label={officer?"Meeting action tracker":"My meeting actions"}>
 <h4 className="font-semibold">{officer?"Meeting action tracker":"My meeting actions"}</h4>
 {officer&&(!closed?<p className="ms-small">Publish the meeting minutes before assigning confirmed actions.</p>:<form onSubmit={assign} className="ms-action-form">
 {!!options.length&&<label>Choose a proposed action to review<select className="field" value="" onChange={e=>setTask(e.target.value)}><option value="">Select a suggestion</option>{options.map((s,i)=><option key={i} value={s}>{s.slice(0,140)}</option>)}</select></label>}
 <label>Confirmed action<textarea className="field" value={task} onChange={e=>setTask(e.target.value)} required minLength={3} maxLength={1000}/></label>
 <label>Responsible member<select className="field" value={assignee} onChange={e=>setAssignee(e.target.value)} required><option value="">Select an active member</option>{people.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
 <label>Deadline (optional)<input className="field" type="date" value={due} onChange={e=>setDue(e.target.value)}/></label>
 <button type="submit" className="btn btn-primary" disabled={busy||!task.trim()||!assignee}>Assign approved action</button></form>)}
 {officer&&closed&&candidates.length>0&&<div className="ms-action-form"><h4>Assign confirmed actions together</h4><p className="ms-small">Unique exact-name matches only. Review these AI-extracted details against the published minutes.</p>{candidates.map((x,i)=><p key={i}><strong>{x.task}</strong> · {x.name}{x.due_date?" · "+x.due_date:""}</p>)}<label className="ms-consent"><input type="checkbox" checked={reviewBatch} onChange={e=>setReviewBatch(e.target.checked)}/> I confirm these assignments and deadlines were agreed by the meeting.</label><button type="button" className="btn btn-primary" disabled={busy||!reviewBatch} onClick={()=>void assignBatch()}>Assign {candidates.length} confirmed actions</button></div>}
 {notice&&<p role="status" className="ms-small">{notice}</p>}
 {tasks.length>0&&<div className="flex flex-wrap items-center gap-2 my-3"><label>Show actions <select className="field" value={filter} onChange={e=>setFilter(e.target.value)}>{["Pending","Overdue","Completed","Cancelled","All"].map(value=><option key={value}>{value}</option>)}</select></label><span className="text-sm">Showing {visibleTasks.length} of {tasks.length} loaded actions (up to 100)</span></div>}
 {tasks.length>0&&!visibleTasks.length&&<p className="ms-small">No actions match this filter.</p>}
 {visibleTasks.map(t=><article className="ms-job" key={t.id}><div><strong>{t.task}</strong><p>{t.status}{t.due_date?" · Due "+t.due_date:""}{t.status==="Pending"&&t.due_date&&t.due_date<date&&<strong className="ml-2 text-red-700">Overdue</strong>}{t.status==="Pending"&&t.due_date===date&&<strong className="ml-2 text-amber-800">Due today</strong>}{officer?" · "+(people.find(p=>p.id===t.assignee)?.name||"Assigned member"):""}</p></div><div className="ms-buttons">{t.status==="Pending"&&<button className="btn btn-outline" type="button" disabled={busy} onClick={()=>void status(t.id,"Completed")}>Mark complete</button>}{officer&&t.status==="Pending"&&<button className="btn btn-outline" type="button" disabled={busy} onClick={()=>void status(t.id,"Cancelled")}>Cancel</button>}{officer&&t.status!=="Pending"&&<button className="btn btn-outline" type="button" disabled={busy} onClick={()=>void status(t.id,"Pending")}>Reopen</button>}</div></article>)}
 </section>;
}
