"use client";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { LogOut } from "lucide-react";
export default function SignOutButton(){const router=useRouter();return <button className="btn btn-outline !px-3 !py-2 text-sm" onClick={async()=>{const supabase=createClient();await supabase.auth.signOut();router.replace("/login");router.refresh();}}><LogOut size={15}/> Sign out</button>}
