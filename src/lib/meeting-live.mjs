export const LIVE_MAX_SECONDS=5400;
export const LIVE_MAX_PENDING=6;
export function liveWav(pcm){
 const data=new Uint8Array(pcm),header=new ArrayBuffer(44),v=new DataView(header),tag=(p,s)=>{for(let i=0;i<s.length;i++)v.setUint8(p+i,s.charCodeAt(i));};
 tag(0,"RIFF");v.setUint32(4,data.byteLength+36,true);tag(8,"WAVE");tag(12,"fmt ");v.setUint32(16,16,true);v.setUint16(20,1,true);v.setUint16(22,1,true);v.setUint32(24,16000,true);v.setUint32(28,32000,true);v.setUint16(32,2,true);v.setUint16(34,16,true);tag(36,"data");v.setUint32(40,data.byteLength,true);
 return new Blob([header,data],{type:"audio/wav"});
}
export function liveText(rows,field="transcript"){
 return rows.slice().sort((a,b)=>a.seq-b.seq).map(r=>r[field]).filter(Boolean).join("\n\n");
}
