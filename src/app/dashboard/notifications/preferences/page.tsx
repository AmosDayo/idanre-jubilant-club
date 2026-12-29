import Link from "next/link";
import BirthdayPreferences from "@/components/BirthdayPreferences";
import {redirect} from "next/navigation";
import {ArrowLeft,Bell,Mail,ShieldCheck,Settings} from "lucide-react";
import {createClient} from "@/lib/supabase/server";
import RoleNavigation from "@/components/RoleNavigation";
import EmailDeliveryPreference from "@/components/EmailDeliveryPreference";
import PushPreferences from "@/components/PushPreferences";
import WhatsAppPreferences from "@/components/WhatsAppPreferences";
import MeetingWhatsAppPreferences from "@/components/MeetingWhatsAppPreferences";
import "../notification-centre.css";
export default async function NotificationPreferencesPage(){
 const db=await createClient();const {data:{user},error}=await db.auth.getUser();
 if(error||!user)redirect("/login");
 const profile=await db.from("profiles").select("role,email_notifications_enabled").eq("id",user.id).single();
 if(profile.error||!profile.data)throw Error("Unable to load your notification preferences.");
 return <><a className="skip-link" href="#notification-title">Skip to notification preferences</a><RoleNavigation userId={user.id} role={profile.data.role}/>
 <main id="main-content" tabIndex={-1} className="nc-page"><div className="nc-shell">
 <header className="nc-hero"><div><span className="nc-kicker"><Settings size={16}/> IDANRE JUBILANT CLUB</span><h1 id="notification-title" tabIndex={-1}>Notification Preferences</h1><p>Choose how the club reaches you. Each channel has its own delivery and consent rules.</p></div><div className="nc-hero-actions"><Link href="/dashboard/notifications" className="nc-button nc-primary"><ArrowLeft size={18}/>Notification centre</Link><Link href="/dashboard/settings" className="nc-button nc-hero-secondary">Profile settings</Link></div></header>
 <section className="nc-panel nc-policy"><span className="nc-icon"><ShieldCheck size={24}/></span><div><h2>Essential in-app notices stay available</h2><p>Financial and membership confirmations remain in your private portal. Optional email, WhatsApp and device delivery can be managed independently; authentication and security emails are separate.</p></div></section>
 <div className="nc-preferences-grid">
 <section className="nc-channel"><div className="nc-channel-head"><span className="nc-icon"><Bell size={22}/></span><div><h2>In-app notifications</h2><p>Always available in the member portal</p></div></div><p>Read official club notices, financial updates and meeting invitations securely in your inbox.</p><Link href="/dashboard/notifications" className="nc-button nc-secondary">Open notification centre</Link></section>
 <section className="nc-channel"><div className="nc-channel-head"><span className="nc-icon"><Mail size={22}/></span><div><h2>Email delivery</h2><p>Verified account address</p></div></div><EmailDeliveryPreference memberId={user.id} initial={profile.data.email_notifications_enabled??true}/></section>
 <BirthdayPreferences/><PushPreferences premium/><WhatsAppPreferences premium/><MeetingWhatsAppPreferences premium/>
 </div></div></main></>;
}
