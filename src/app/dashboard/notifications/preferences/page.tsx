import Link from "next/link";
import BirthdayPreferences from "@/components/BirthdayPreferences";
import {redirect} from "next/navigation";
import {ArrowLeft,Bell,Mail,MessageCircle,ShieldCheck,Settings,Smartphone,Cake} from "lucide-react";
import {createClient} from "@/lib/supabase/server";
import RoleNavigation from "@/components/RoleNavigation";
import EmailDeliveryPreference from "@/components/EmailDeliveryPreference";
import PushPreferences from "@/components/PushPreferences";
import WhatsAppPreferences from "@/components/WhatsAppPreferences";
import MeetingWhatsAppPreferences from "@/components/MeetingWhatsAppPreferences";
import "../notification-centre.css";
import "@/app/dashboard/preferences-v3.css";
export default async function NotificationPreferencesPage(){
 const db=await createClient();const {data:{user},error}=await db.auth.getUser();
 if(error||!user)redirect("/login");
 const profile=await db.from("profiles").select("role,email_notifications_enabled").eq("id",user.id).single();
 if(profile.error||!profile.data)throw Error("Unable to load your notification preferences.");
 return <><a className="skip-link" href="#notification-title">Skip to notification preferences</a><RoleNavigation userId={user.id} role={profile.data.role}/>
 <main id="main-content" tabIndex={-1} className="nc-page prefs-page"><div className="nc-shell prefs-shell">
 <header className="nc-hero prefs-hero"><div><span className="nc-kicker"><Settings size={16}/> IDANRE JUBILANT CLUB · COMMUNICATIONS</span><h1 id="notification-title" tabIndex={-1}>Notification preferences</h1><p>Choose what you receive and how the club reaches you.</p></div><div className="nc-hero-actions"><Link href="/dashboard/notifications" className="nc-button nc-hero-secondary"><ArrowLeft size={18}/>Notification centre</Link></div></header>
 <section className="prefs-group" aria-labelledby="notification-channels"><h2 id="notification-channels">Notification channels</h2>
 <div className="prefs-row"><span className="prefs-icon"><Bell size={22}/></span><span className="prefs-copy"><strong>Essential in-app notices</strong><small>Official club, financial and membership notices in your private inbox.</small></span><span className="prefs-state">Always on</span></div>
 <div className="prefs-channel"><span className="prefs-icon"><Mail size={22}/></span><div className="prefs-channel-content"><EmailDeliveryPreference memberId={user.id} initial={profile.data.email_notifications_enabled??true} verified={Boolean(user.email_confirmed_at)}/></div></div>
 <div className="prefs-channel"><span className="prefs-icon"><Smartphone size={22}/></span><div className="prefs-channel-content"><PushPreferences premium compact/></div></div>
 <div className="prefs-channel"><span className="prefs-icon"><MessageCircle size={22}/></span><div className="prefs-channel-content"><h3>WhatsApp notifications</h3><p>Separate consent for each category on your saved phone number. Delivery requires approved club provider settings.</p><div className="prefs-nested"><WhatsAppPreferences premium compact/><MeetingWhatsAppPreferences premium compact/></div><Link className="prefs-text-link" href="/dashboard/settings#account-profile">Update saved phone number</Link></div></div>
 </section>
 <section className="prefs-group" aria-labelledby="notification-topics"><h2 id="notification-topics">Optional notification topics</h2><div className="prefs-channel"><span className="prefs-icon"><Cake size={22}/></span><div className="prefs-channel-content"><BirthdayPreferences mode="notices"/></div></div></section>
 <aside className="prefs-policy-note"><ShieldCheck size={22}/><div><strong>Your notifications, your choice</strong><p>Authentication and security emails are separate. A saved consent or subscription does not confirm provider delivery. To control who can see your birthday, use <Link href="/dashboard/settings#account-privacy">account privacy</Link>.</p></div></aside>
 </div></main></>;
}
