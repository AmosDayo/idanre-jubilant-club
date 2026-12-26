// Safe paths for the browser and server; no email or authentication token is put in these URLs.
export function renewalPath(reference,expired=false){
 const query=new URLSearchParams();
 if(expired&&typeof reference==="string"&&/^v1\.[A-Za-z0-9_-]{1,697}$/.test(reference))query.set("renewal",reference);
 return "/confirmation-renewal"+(query.size?"?"+query.toString():"");
}
export function isExpiredConfirmation(params){return params.get("error_code")==="otp_expired";}
