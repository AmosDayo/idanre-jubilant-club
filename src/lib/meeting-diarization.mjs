import {meetingTime} from "./meeting-studio.mjs";
/** @param {{results?:{utterances?:{start?:number,speaker?:number,transcript?:string}[]}}} data @param {number} offset @param {number} duration @param {number} section */
export function formatSectionSpeakers(data,offset,duration,section){
 const utterances=data.results?.utterances;if(!Array.isArray(utterances)||!utterances.length)return null;
 const lines=[];let previous=-1,hasLabel=false;
 for(const u of utterances){const words=typeof u.transcript==="string"?u.transcript.replace(/[\r\n]+/g," ").trim():"";if(!words)continue;
 if(typeof u.start!=="number"||!Number.isFinite(u.start)||u.start<0||u.start>=duration||u.start<previous)return null;previous=u.start;
 const label=typeof u.speaker==="number"&&Number.isSafeInteger(u.speaker)&&u.speaker>=0&&u.speaker<100;
 if(label)hasLabel=true;
 lines.push("["+meetingTime(offset+u.start)+"] "+(label?"Speaker "+(u.speaker+1)+" (unconfirmed, section "+(section+1)+"): ":"")+words);
 }
 const result=lines.join("\n");return hasLabel&&result.length<=6000?result:null;
}
