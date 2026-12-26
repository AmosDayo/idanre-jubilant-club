import {NextResponse,type NextRequest} from "next/server";
import {createClient as createSupabaseClient} from "@supabase/supabase-js";
import {normalizeConfirmationEmail,sealConfirmationReference,openConfirmationReference} from "@/lib/server/confirmation-reference.mjs";

export const runtime="nodejs";
const headers={"Cache-Control":"no-store","Referrer-Policy":"no-referrer"};
// Keep responses identical for absent, confirmed, blocked, rate-limited and eligible accounts.
const accepted=()=>NextResponse.json({accepted:true},{headers});

export async function POST(request:NextRequest){
 const origin=request.headers.get("origin");
 if((origin&&origin!==request.nextUrl.origin)||request.headers.get("sec-fetch-site")==="cross-site"||
    !request.headers.get("content-type")?.startsWith("application/json")){
   return NextResponse.json({error:"Invalid request origin."},{status:403,headers});
 }
 let body:{action?:unknown;email?:unknown;reference?:unknown};
 try{body=await request.json();if(!body||typeof body!=="object")throw new Error("Invalid body");}
 catch{return NextResponse.json({error:"Invalid request."},{status:400,headers});}
 const serviceKey=process.env.SUPABASE_SERVICE_ROLE_KEY;
 const url=process.env.NEXT_PUBLIC_SUPABASE_URL;
 const anonKey=process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
 if(!serviceKey||!url||!anonKey)return NextResponse.json({error:"Confirmation service is temporarily unavailable."},{status:503,headers});
 const secret=process.env.CONFIRMATION_RENEWAL_SECRET||serviceKey;
 if(body.action==="prepare"){
   const email=normalizeConfirmationEmail(body.email);
   if(!email)return NextResponse.json({error:"Enter a valid email address."},{status:400,headers});
   // Preparing an opaque reference does not look up an account or send an email.
   return NextResponse.json({reference:sealConfirmationReference(email,secret)},{headers});
 }
 if(body.action!=="renew")return NextResponse.json({error:"Invalid request."},{status:400,headers});
 const reference=typeof body.reference==="string"?openConfirmationReference(body.reference,secret):null;
 const email=typeof body.reference==="string"?reference?.email:normalizeConfirmationEmail(body.email);
 if(!email)return accepted();
 try{
   const admin=createSupabaseClient(url,serviceKey,{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}});
   const {data:claimed,error:claimError}=await admin.rpc("club_claim_confirmation_renewal",{p_email:email,p_issued_at:reference?.issuedAt??null});
   if(claimError){console.error("Confirmation renewal reservation failed.",claimError.code);return accepted();}
   if(claimed!==true)return accepted();
   const redirect=new URL("/auth/callback",process.env.NEXT_PUBLIC_SITE_URL||request.nextUrl.origin);
   redirect.searchParams.set("next","/dashboard");
   redirect.searchParams.set("renewal",sealConfirmationReference(email,secret));
   // Resend signup confirmation works for existing unconfirmed users, including
   // invitees. Unlike inviteUserByEmail it can never create a deleted account.
   // Implicit flow supports opening the new email on a different browser/device.
   const mailer=createSupabaseClient(url,anonKey,{auth:{flowType:"implicit",persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}});
   const {error}=await mailer.auth.resend({type:"signup",email,options:{emailRedirectTo:redirect.toString()}});
   if(error)console.error("Confirmation renewal email failed.",error.code);
 }catch{console.error("Confirmation renewal service failed.");}
 return accepted();
}
