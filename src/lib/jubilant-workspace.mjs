// Pure history and quick-action helpers, shared across the responsive workspace.
export function historyTitle(row){return (typeof row.title==="string"&&row.title.trim())||row.turns?.[0]?.question?.slice(0,100)||"Untitled conversation";}
export function cleanHistoryTurns(turns,mode){
 return turns.filter(t=>!t.retry&&typeof t.question==="string"&&(t.answer||t.stale)).slice(-30).map(t=>mode==="club"?{question:t.question,topic:t.topic,context:t.context}:{question:t.question,answer:t.answer});
}
export function filterHistory(rows,query){
 const q=query.trim().toLowerCase();
 return rows.filter(r=>!q||historyTitle(r).toLowerCase().includes(q)||r.turns?.some(t=>String(t.question).toLowerCase().includes(q))).slice().sort((a,b)=>Number(b.pinned)-Number(a.pinned)||String(b.changed).localeCompare(String(a.changed)));
}
const topic=(label,question,desc)=>({label,question,desc});
export function topicPrompts(guest,club,role,path=""){
 if(!club)return [topic("Draft a message","Help me draft a meeting agenda","Writing"),topic("Explain a concept","Explain compound interest","Learning"),topic("Generate ideas","Suggest community projects","Brainstorming")];
 if(guest)return [topic("Join the club","How can I join?","Membership"),topic("Club history","Club history","Heritage"),topic("Leadership","Leadership","Public officers"),topic("Public events","Public events","Activities")];
 const common=[topic("My finances","How much do I owe?","Dues and payments"),topic("Membership","Show current club officers","Officers"),topic("Constitution","What does the constitution say?","Approved rules"),topic("Club events","Next event","Meetings and events"),topic("Financial analysis","Show quarterly financial performance","Ledger trends"),topic("Projects","Show project progress","Recorded milestones")];
 const specific=role==="Admin"?[topic("Applications","Pending applications","Membership review"),topic("Audit activity","Audit log","Administration")]:role==="Financial Secretary"?[topic("Reconciliation","Reconciliation","Pending reconciliation"),topic("Outstanding dues","Who has outstanding dues?","Member balances")]:role==="President"?[topic("Project status","Show project progress","Current milestones"),topic("Meeting resolutions","Meeting minutes","Decisions")]:role==="Secretary"?[topic("Meeting minutes","Meeting minutes","Recorded resolutions")]:[];
 if(path.includes("finance")&&!specific.length)return [common[0],common[4],topic("Investments","Investments","Recorded investments"),...common.slice(1,4)];
 return [...specific,...common].filter((t,i,a)=>a.findIndex(x=>x.question===t.question)===i).slice(0,6);
}
