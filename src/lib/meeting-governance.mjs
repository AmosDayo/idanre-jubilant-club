// No constitutional threshold or speaker identity is inferred.
/** @param {number} eligible @param {number} present @param {number} required */
export function quorumStatus(eligible,present,required){
 if(![eligible,present,required].every(Number.isSafeInteger)||eligible<1||present<0||present>eligible||required<1||required>eligible)return null;
 return {met:present>=required,shortfall:Math.max(0,required-present)};
}
/** @param {string} transcript */
export function reviewableSpeakerLines(transcript){
 return transcript.split(/\r?\n/).map((text,index)=>({text,index})).filter(row=>/^\[(?:\d+:)?\d+:[0-5]\d\]\s+\S/.test(row.text)&&!/^\[(?:\d+:)?\d+:[0-5]\d\]\s+\[/.test(row.text));
}
/** @param {string} transcript @param {number} index @param {string} label */
export function labelSpeaker(transcript,index,label){
 const name=label.trim();if(!name||name.length>50||/[:\r\n\[\]<>]/.test(name))return null;
 const lines=transcript.split("\n");if(!Number.isSafeInteger(index)||index<0||index>=lines.length)return null;
 const line=lines[index],m=line.match(/^(\[(?:\d+:)?\d+:[0-5]\d\]\s+)(.*)$/);if(!m||!m[2].trim()||m[2].startsWith("["))return null;
 const words=m[2].replace(/^(?:Speaker \d+ \(unconfirmed(?:, section \d+)?\)|[^:\r\n]{1,50} \(officer-confirmed\)):\s+/,"");
 lines[index]=m[1]+name+" (officer-confirmed): "+words;
 return lines.join("\n");
}
