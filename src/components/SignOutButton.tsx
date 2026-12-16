"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { LogOut } from "lucide-react";
export default function SignOutButton(){const router=useRouter();const [error,setError]=useState("");const [loading,setLoading]=useState(false);async function signOut(){setError("");setLoading(true);try{const supabase=createClient();const {error}=await supabase.auth.signOut();if(error)throw error;router.replace("/login");router.refresh();}catch(error){console.error("Unable to sign out.",error);setError("Sign out failed. Please try again.");}finally{setLoading(false);}}return <div className="signout-control"><button disabled={loading} type="button" aria-label={loading?"Signing out":"Sign out"} className="btn btn-outline signout-button disabled:opacity-60" onClick={signOut}><LogOut size={15}/> <span>{loading?"Signing out…":"Sign out"}</span></button>{error&&<p role="alert" className="mt-1 text-xs text-red-700">{error}</p>}</div>}
