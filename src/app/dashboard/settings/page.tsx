import { SiteText } from "@/components/SiteLanguage";
import InstallClubApp from "@/components/InstallClubApp";
import { displayClubPosition } from "@/lib/club-position";
import { Settings as PageIcon,UserRound,ShieldCheck,LockKeyhole,Bell,Accessibility,Smartphone,ArrowRight,HelpCircle } from "lucide-react";
import "./account-centre.css";
import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import ProfileEditor from "@/components/ProfileEditor";
import MemberPreferences from "@/components/MemberPreferences";
import { signedAvatarUrl } from "@/lib/supabase/avatars";
import RoleNavigation from "@/components/RoleNavigation";

export default async function MemberSettingsPage() {
  const supabase = await createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();
  if (authError || !user) redirect("/login");

  const { data: profile, error: profileError } = await supabase
    .from("profiles")
    .select("*")
    .eq("id", user.id)
    .single();
  if (profileError) {
    console.error("Unable to load member profile settings.", profileError);
    throw new Error("Unable to load profile settings.");
  }
  const { data: positionRecord } = await supabase.from("member_directory").select("club_position").eq("id", user.id).maybeSingle();
  const avatarPreviewUrl = await signedAvatarUrl(supabase, profile.avatar_url);

  return (
    <>
      <a className="skip-link" href="#settings-title">
        Skip to profile settings
      </a>
      
      <RoleNavigation userId={user.id} role={profile.role} />
      <main
        id="main-content"
        tabIndex={-1}
        className="acct-page"
      >
        <div className="acct-shell">
          <header className="acct-hero"><div><span className="acct-kicker"><PageIcon size={17}/> IDANRE JUBILANT CLUB · MY ACCOUNT</span><h1 id="settings-title" tabIndex={-1}>Account settings</h1><p>Manage your profile, privacy, security and communication preferences.</p><span className="acct-identity">{profile.full_name||"Member"} · {displayClubPosition(positionRecord?.club_position)}</span></div><Link href={"/members/"+user.id} className="acct-hero-link">View member profile<ArrowRight size={17}/></Link></header>
          <nav className="acct-index" aria-label="Account settings sections">{[{label:"Profile",href:"#account-profile",Icon:UserRound},{label:"Privacy",href:"#account-privacy",Icon:ShieldCheck},{label:"Security",href:"#account-security",Icon:LockKeyhole},{label:"Notifications",href:"#account-notifications",Icon:Bell},{label:"Accessibility",href:"#account-accessibility",Icon:Accessibility},{label:"Devices",href:"#account-devices",Icon:Smartphone}].map(({label,href,Icon})=><a href={href} key={href}><Icon size={20}/>{label}</a>)}</nav>
          <div className="acct-grid">
          <section id="account-profile" className="acct-card settings-profile-panel"><div className="acct-head"><span className="acct-icon"><UserRound size={22}/></span><div><h2>Personal information</h2><p>Maintain your official member profile and contact details.</p></div></div>
            <ProfileEditor
              memberId={user.id}
              initialAvatarPreviewUrl={avatarPreviewUrl}
              initial={{
                full_name: profile.full_name || "",
                phone: profile.phone || null,
                bio: profile.bio || null,
                occupation: profile.occupation || null,
                home_address: profile.home_address || null,
                avatar_url: profile.avatar_url || null,
                date_of_birth: profile.date_of_birth || null,
                gender: profile.gender || null,
                marital_status: profile.marital_status || null,
                nationality: profile.nationality || null,
                state_of_origin: profile.state_of_origin || null,
                local_government: profile.local_government || null,
                emergency_contact_name: profile.emergency_contact_name || null,
                emergency_contact_phone:
                  profile.emergency_contact_phone || null,
              }}
            />
          </section>
          <section id="account-privacy" className="acct-card"><div className="acct-head"><span className="acct-icon"><ShieldCheck size={22}/></span><div><h2>Privacy settings</h2><p>Choose which optional details appear to other members.</p></div></div>
            <p className="mb-6 mt-2 text-sm leading-6 text-slate-600">
              Contact, emergency, and demographic details stay private. All
              active members and verified administrators can see membership
              numbers, joining dates, attendance, club service, dues, historical
              contributions and outstanding balances. Personal sharing choices
              do not hide official records. Receipt references stay private.
            </p>
            <Link
              href="/dashboard/community#birthdays"
              className="mb-4 inline-block underline"
            >
              Manage birthday sharing (day and month only)
            </Link>
            <MemberPreferences
              memberId={user.id}
              privacyOnly
              initial={{
                share_avatar: profile.share_avatar ?? false,
                share_bio: profile.share_bio ?? false,
                share_occupation: profile.share_occupation ?? false,
                email_notifications_enabled:
                  profile.email_notifications_enabled ?? true,
              }}
            />
          </section>
          <section id="account-security" className="acct-card"><div className="acct-head"><span className="acct-icon"><LockKeyhole size={22}/></span><div><h2>Account security</h2><p>Recover your password using the verified account email.</p></div></div><Link href="/forgot-password" className="acct-action">Request password reset<ArrowRight size={17}/></Link>{profile.role==="admin"&&<Link href="/admin-security" className="acct-action">Administrator verification<ArrowRight size={17}/></Link>}</section>
          <section id="account-notifications" className="acct-card"><div className="acct-head"><span className="acct-icon"><Bell size={22}/></span><div><h2>Notifications</h2><p>Manage email, WhatsApp and per-device delivery.</p></div></div><Link href="/dashboard/notifications/preferences" className="acct-action">Manage notification preferences<ArrowRight size={17}/></Link></section>
          <section id="account-accessibility" className="acct-card"><div className="acct-head"><span className="acct-icon"><Accessibility size={22}/></span><div><h2>Accessibility</h2><p>Adjust language, text size, contrast, motion and simple mode.</p></div></div><Link href="/help/accessibility" className="acct-action"><SiteText>Accessibility settings</SiteText><ArrowRight size={17}/></Link></section>
          <section id="account-devices" className="acct-card"><div className="acct-head"><span className="acct-icon"><Smartphone size={22}/></span><div><h2>App and devices</h2><p>Install the club app on supported devices.</p></div></div><InstallClubApp/><Link href="/dashboard/notifications/preferences" className="acct-action">Device notification controls<ArrowRight size={17}/></Link></section>
          </div><Link href="/dashboard/help" className="acct-action acct-help"><HelpCircle size={18}/><SiteText>Help</SiteText><ArrowRight size={17}/></Link>
        </div>
      </main>
    </>
  );
}
