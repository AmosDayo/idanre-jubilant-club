export type ExpiryAccount = {expires_at:string|null;paused_seconds:number|null;last_error:string|null};
export function expiryState(a:ExpiryAccount,now:number) {
 const parsed=a.expires_at?Date.parse(a.expires_at):NaN;
 const remaining=a.paused_seconds!==null?Math.max(0,Math.floor(a.paused_seconds)):Number.isFinite(parsed)?Math.max(0,Math.ceil((parsed-now)/1000)):null;
 const status=a.last_error?"blocked":a.paused_seconds!==null?"paused":remaining===null?"unscheduled":remaining===0?"expired":remaining<3600?"critical":remaining<86400?"soon":"active";
 const label={blocked:"Cleanup blocked",paused:"Paused",unscheduled:"Not scheduled",expired:"Expired · awaiting cleanup",critical:"Critical",soon:"Expiring soon",active:"Active"}[status];
 const s=remaining??0;
 return {remaining,status,label,parts:[Math.floor(s/86400),Math.floor(s%86400/3600),Math.floor(s%3600/60),s%60].map(n=>String(n).padStart(2,"0"))};
}
