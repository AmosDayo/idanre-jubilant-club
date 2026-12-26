import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { renewalPath,isExpiredConfirmation } from "@/lib/confirmation-renewal.mjs";

export async function GET(request: NextRequest) {
  const requestUrl = new URL(request.url);
  const params=requestUrl.searchParams;
  const code=params.get("code");
  const requestedPath=params.get("next");
  const type=params.get("type");
  const tokenHash=params.get("token_hash");
  const reference=params.get("renewal");
  const recovery=type==="recovery"||(requestedPath === "/reset-password"&&params.get("invite")!=="1");
  const invite=!recovery&&(params.get("invite")==="1"||requestedPath==="/dashboard"||type==="invite"||type==="signup"||type==="email");
  const nextPath=invite?"/reset-password?invite=1":recovery?"/reset-password":"/application-status";
  const redirect=(path:string)=>NextResponse.redirect(new URL(path,requestUrl.origin),{headers:{"Cache-Control":"no-store","Referrer-Policy":"no-referrer"}});
  const failed=(expired=false)=>redirect(invite?renewalPath(reference,expired):recovery?"/forgot-password?error=expired":"/login?error=invitation");

  // Never exchange or grant a session for an expired/error callback.
  if(params.has("error")||params.has("error_code"))return failed(isExpiredConfirmation(params));
  if(tokenHash&&(type==="invite"||type==="recovery"||type==="signup"||type==="email")){
    const supabase=await createClient();
    const {error}=await supabase.auth.verifyOtp({token_hash:tokenHash,type});
    if(!error)return redirect(type==="recovery"?"/reset-password":"/reset-password?invite=1");
    return failed(error.code==="otp_expired");
  }
  if(code){
    const supabase=await createClient();
    const {error}=await supabase.auth.exchangeCodeForSession(code);
    if(!error)return redirect(nextPath);
    console.error("Unable to exchange the Supabase auth callback code.",error.code);
    return failed(error.code==="otp_expired");
  }
  // Supabase implicit email links return credentials or errors in a browser-only
  // fragment. Redirect without a fragment so the browser carries it forward.
  if(invite||recovery){
    const next=new URL(nextPath,requestUrl.origin);
    if(invite&&reference&&/^v1\.[A-Za-z0-9_-]{1,697}$/.test(reference))next.searchParams.set("renewal",reference);
    return redirect(next.pathname+next.search);
  }
  return failed();
}
