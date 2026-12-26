"use client";
import {useState} from "react";
import Link from "next/link";
import {quorumStatus,reviewableSpeakerLines,labelSpeaker} from "@/lib/meeting-governance.mjs";
import {MAX_MEETING_TEXT} from "@/lib/meeting-studio.mjs";
export default function MeetingGovernanceTools({transcript,disabled,onTranscript}:{transcript:string;disabled:boolean;onTranscript:(text:string)=>void}){
 const [eligible,setEligible]=useState(""),[present,setPresent]=useState(""),[required,setRequired]=useState(""),[confirmed,setConfirmed]=useState(false);
 const [line,setLine]=useState(""),[name,setName]=useState(""),[notice,setNotice]=useState("");
 const quorum=eligible&&present&&required&&confirmed?quorumStatus(Number(eligible),Number(present),Number(required)):null;
 const lines=reviewableSpeakerLines(transcript),selected=lines.find(row=>String(row.index)===line);
 function apply(){if(disabled||!selected)return;const result=labelSpeaker(transcript,selected.index,name);if(!result||result.length>MAX_MEETING_TEXT){setNotice("Enter a valid speaker name and check the transcript length.");return;}onTranscript(result);setName("");setLine("");setNotice("Speaker label updated in the working draft. Spoken words and timestamps retained.");}
 return <details className="ms-section"><summary className="font-semibold">Meeting governance and speaker review</summary>
 <div className="ms-section mt-3"><h4>Quorum readiness check</h4><p className="ms-small">Enter the actual attendance and the threshold confirmed under the approved club rules. This worksheet is not a formal attendance register and does not authorise a vote.</p>
 <div className="grid gap-2 sm:grid-cols-3">{[{title:"Eligible members",value:eligible,set:setEligible},{title:"Members present",value:present,set:setPresent},{title:"Required quorum (number)",value:required,set:setRequired}].map(field=><label key={field.title}>{field.title}<input className="field" type="number" min={field.title==="Members present"?0:1} step={1} value={field.value} onChange={e=>{field.set(e.target.value);setConfirmed(false);}}/></label>)}</div>
 <label className="ms-consent"><input type="checkbox" checked={confirmed} onChange={e=>setConfirmed(e.target.checked)}/> I have verified the attendance count and applicable threshold.</label>
 <p role="status">{quorum?(quorum.met?"Entered quorum threshold met.":"Quorum not met: "+quorum.shortfall+" additional eligible member(s) required."):"Enter and confirm valid counts."}</p>
 <p className="ms-small">Record the confirmed figures in the minutes. No quorum status is saved automatically.</p><Link className="btn btn-outline" href="/dashboard/office/polls" target="_blank" rel="noopener noreferrer">Open advisory polls</Link><p className="ms-small">Use existing authorised polls in a separate tab. Polls are advisory and are not secret ballots or binding votes.</p></div>
 <div className="ms-section"><h4>Officer-confirmed speaker labels</h4><p className="ms-small">Select a timestamped speech line and confirm its speaker. Never infer identity from a voice or label uncertain speech as confirmed.</p>
 <label>Timestamped speech line<select className="field" value={line} disabled={disabled} onChange={e=>{setLine(e.target.value);setName("");}}><option value="">Select a line</option>{lines.map(row=><option value={String(row.index)} key={row.index}>{row.text.slice(0,140)}</option>)}</select></label>
 {selected&&<p className="whitespace-pre-wrap text-sm">{selected.text}</p>}
 <label>Confirmed speaker name or role<input className="field" maxLength={50} disabled={disabled||!selected} value={name} onChange={e=>setName(e.target.value)}/></label>
 <button type="button" className="btn btn-outline" disabled={disabled||!selected||!name.trim()} onClick={apply}>Apply confirmed label</button>
 {notice&&<p role="status">{notice}</p>}</div></details>;
}
