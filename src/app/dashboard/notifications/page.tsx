import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import RoleNavigation from "@/components/RoleNavigation";
import NotificationsList from "@/components/NotificationsList";
import {pageSize} from "@/lib/notification-centre.mjs";
import "./notification-centre.css";

export default async function NotificationsPage() {
  const supabase = await createClient();
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) redirect("/login");
  const [profile, inbox, unread] = await Promise.all([
    supabase.from("profiles").select("role").eq("id", user.id).single(),
    supabase.from("notifications").select("id,type,title,body,href,created_at,read_at",{count:"exact"}).eq("user_id",user.id).order("created_at",{ascending:false}).order("id",{ascending:false}).range(0,pageSize-1),
    supabase.from("notifications").select("id",{count:"exact",head:true}).eq("user_id",user.id).is("read_at",null)
  ]);
  if(profile.error||!profile.data||inbox.error||unread.error){
    console.error("Unable to load member notifications.",{profileError:profile.error,notificationsError:inbox.error,unreadError:unread.error});
    throw new Error("Unable to load your notifications.");
  }
  return <>
    <a className="skip-link" href="#notification-title">Skip to notifications</a>
    <RoleNavigation userId={user.id} role={profile.data.role}/>
    <main id="main-content" tabIndex={-1} className="nc-page">
      <NotificationsList admin={profile.data.role==="admin"} userId={user.id} initial={inbox.data||[]} initialTotal={inbox.count??0} initialUnread={unread.count??0}/>
    </main>
  </>;
}
