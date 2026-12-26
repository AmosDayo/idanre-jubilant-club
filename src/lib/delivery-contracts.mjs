import {createHmac,timingSafeEqual} from "node:crypto";
/** @param {unknown} value */
export function gatewayReference(value){return typeof value==="string"&&/^ijc-[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(value);}
/** @param {unknown} value */
export function checkoutUrl(value){if(typeof value!=="string"||value.length>2048)return null;try{const u=new URL(value);return u.origin==="https://checkout.paystack.com"&&!u.username&&!u.password&&!u.hash?u.href:null;}catch{return null;}}
/** @param {{reference?:unknown,amount?:unknown,currency?:unknown,status?:unknown,domain?:unknown,paid_at?:unknown}} result @param {{reference:string,amount_kobo:number}} intent @param {string} mode @param {number} now */
export function verifiedPayment(result,intent,mode,now=Date.now()){
 if(result.reference!==intent.reference||result.amount!==intent.amount_kobo||result.currency!=="NGN"||result.status!=="success"||result.domain!==mode||typeof result.paid_at!=="string")return null;
 const paid=Date.parse(result.paid_at);if(!Number.isFinite(paid)||paid>now+300000)return null;
 return {paidOn:new Date(paid+3600000).toISOString().slice(0,10),verifiedAt:new Date(now).toISOString()};
}
/** @param {Buffer} raw @param {string|null} header @param {string} secret @param {number} now */
export function verifyGatewaySignature(raw,header,secret,now=Math.floor(Date.now()/1000)){
 if(!header||!secret.startsWith("whsec_"))return false;
 const parts=header.split(",").map(s=>s.trim()),timestamps=parts.filter(s=>s.startsWith("t="));
 if(timestamps.length!==1||!/^t=\d+$/.test(timestamps[0]))return false;
 const stamp=timestamps[0].slice(2),t=Number(stamp);if(!Number.isSafeInteger(t)||Math.abs(now-t)>300)return false;
 const expected=createHmac("sha512",secret).update(stamp+".").update(raw).digest();
 return parts.filter(s=>s.startsWith("v1=")).some(s=>{const m=s.match(/^v1=whk_[A-Za-z0-9_-]+:([a-f0-9]{128})$/);return !!m&&timingSafeEqual(expected,Buffer.from(m[1],"hex"));});
}
/** @param {unknown} value */
export function pushEndpoint(value){
 if(typeof value!=="string"||value.length>2048)return null;
 try{const u=new URL(value),h=u.hostname;if(u.protocol!=="https:"||u.username||u.password||u.port||u.hash||u.pathname==="/")return null;
 return (["fcm.googleapis.com","android.googleapis.com","updates.push.services.mozilla.com","web.push.apple.com"].includes(h)||h.endsWith(".notify.windows.com")||h.endsWith(".push.apple.com"))?u.href:null;}catch{return null;}
}
/** @param {unknown} value @param {number} length */
export function pushKey(value,length){return typeof value==="string"&&/^[A-Za-z0-9_-]+$/.test(value)&&Buffer.from(value,"base64url").length===length&&Buffer.from(value,"base64url").toString("base64url")===value;}
