import {createCipheriv,createDecipheriv,createHash,randomBytes} from "node:crypto";
// This reference only permits a rate-limited email resend. It is NOT an authentication token.
export function normalizeConfirmationEmail(value) {
  if(typeof value!=="string")return null;
  const email=value.trim().toLowerCase();
  return email.length<=254&&/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)?email:null;
}
const keyFor=secret=>createHash("sha256").update("ijc-confirmation-renewal-v1\0").update(secret).digest();
export function sealConfirmationReference(email,secret,issuedAt=Date.now()){
  const normalized=normalizeConfirmationEmail(email);
  if(!normalized||!secret||!Number.isFinite(issuedAt))throw new Error("Invalid confirmation reference");
  const iv=randomBytes(12),cipher=createCipheriv("aes-256-gcm",keyFor(secret),iv);
  const payload=Buffer.concat([cipher.update(JSON.stringify({email:normalized,issuedAt})),cipher.final()]);
  return "v1."+Buffer.concat([iv,cipher.getAuthTag(),payload]).toString("base64url");
}
export function openConfirmationReference(reference,secret){
  if(typeof reference!=="string"||reference.length>700||!/^v1\.[A-Za-z0-9_-]+$/.test(reference)||!secret)return null;
  try{
    const bytes=Buffer.from(reference.slice(3),"base64url");
    if(bytes.length<29||bytes.toString("base64url")!==reference.slice(3))return null;
    const decipher=createDecipheriv("aes-256-gcm",keyFor(secret),bytes.subarray(0,12));
    decipher.setAuthTag(bytes.subarray(12,28));
    const value=JSON.parse(Buffer.concat([decipher.update(bytes.subarray(28)),decipher.final()]).toString("utf8"));
    const email=normalizeConfirmationEmail(value.email);
    if(!email||!Number.isSafeInteger(value.issuedAt)||value.issuedAt<0||value.issuedAt>Date.now()+60_000)return null;
    return {email,issuedAt:new Date(value.issuedAt).toISOString()};
  }catch{return null;}
}
