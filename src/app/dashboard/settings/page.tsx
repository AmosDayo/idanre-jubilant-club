import InstallClubApp from "@/components/InstallClubApp";
import {displayClubPosition} from "@/lib/club-position";
import {Settings as PageIcon,UserRound,ShieldCheck,LockKeyhole,Bell,Accessibility,Smartphone,ArrowRight,HelpCircle} from "lucide-react";
import "./account-centre.css";
import "@/app/dashboard/preferences-v3.css";
import Link from "next/link";
import Image from "next/image";
import {redirect} from "next/navigation";
import {createClient} from "@/lib/supabase/server";
import ProfileEditor from "@/components/ProfileEditor";
import MemberPreferences from "@/components/MemberPreferences";
import BirthdayPreferences from "@/components/BirthdayPreferences";
import AppearanceTheme from "@/components/AppearanceTheme";
import {SettingsPanel,SettingsLink} from "@/components/AccountSettingsPanel";
import {signedAvatarUrl} from "@/lib/supabase/avatars";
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


  const completed=[profile.full_name,profile.phone,profile.date_of_birth].filter(v=>typeof v==="string"&&v.trim()).length;
  const initials=(profile.full_name||"Member").split(/\s+/).filter(Boolean).slice(0,2).map((v:string)=>v[0]).join("").toUpperCase();
  const assurance=profile.role==="admin"?await supabase.auth.mfa.getAuthenticatorAssuranceLevel():null;
  return <>
    <a className="skip-link" href="#settings-title">Skip to account settings</a>
    <RoleNavigation userId={user.id} role={profile.role}/>
    <main id="main-content" tabIndex={-1} className="acct-page prefs-page"><div className="acct-shell prefs-shell">
      <header className="acct-hero prefs-hero"><div><span className="acct-kicker"><PageIcon size={16}/> IDANRE JUBILANT CLUB · MY ACCOUNT</span><h1 id="settings-title" tabIndex={-1}>Account settings</h1><p>Manage your identity, privacy and personal experience.</p><div className="prefs-identity"><span className="prefs-avatar">{avatarPreviewUrl?<Image src={avatarPreviewUrl} alt="" fill sizes="56px" className="object-cover"/>:initials}</span><span><strong>{profile.full_name||"Member"}</strong><small>{displayClubPosition(positionRecord?.club_position)}{profile.membership_number?" · "+profile.membership_number:""}</small><small>{profile.membership_status||"Membership status unavailable"}</small></span></div></div><Link href={"/members/"+user.id} className="acct-hero-link">View member profile <ArrowRight size={17}/></Link></header>
      <section className="prefs-group" aria-labelledby="account-personal-title"><h2 id="account-personal-title">Personal account</h2>
        <SettingsPanel id="account-profile" title="Personal information" description="Profile, contact details and birthday" icon={<UserRound size={22}/>}>
          <div className="prefs-completion"><div><strong>Basic profile completion</strong><span>{completed} of 3 recorded</span></div><progress aria-label="Basic profile completion" value={completed} max={3}/><p>Name, phone and date of birth. Other profile details are optional for this indicator.</p>{!profile.date_of_birth&&<p className="prefs-note">Add your birthday to take part in club celebrations. Birth year and age remain private.</p>}</div>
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

        </SettingsPanel>
        <SettingsPanel id="account-privacy" title="Privacy & visibility" description="Choose what other members can see" icon={<ShieldCheck size={22}/>}>
          <MemberPreferences memberId={user.id} initial={{share_avatar:profile.share_avatar??false,share_bio:profile.share_bio??false,share_occupation:profile.share_occupation??false}}/>
          <BirthdayPreferences mode="sharing"/>
          <details className="prefs-policy"><summary>What stays private?</summary><p>Contact, emergency and demographic details stay private. Active members and verified administrators can see membership numbers, joining dates, attendance, club service, dues, historical contributions and outstanding balances. Personal sharing choices do not hide official records. Receipt references, birth years and ages stay private.</p></details>
        </SettingsPanel>
        <SettingsPanel id="account-security" title="Account security" description="Password recovery and verification" icon={<LockKeyhole size={22}/>}>
          <p>Account email: {user.email_confirmed_at?"Verified":"Not verified"}</p>
          {profile.role==="admin"&&<p>Administrator session: {assurance?.error?"Verification status unavailable":assurance?.data?.currentLevel==="aal2"?"MFA verified":"Additional verification required"}</p>}
          <Link href="/forgot-password" className="acct-action">Request password reset <ArrowRight size={17}/></Link>
          {profile.role==="admin"&&<Link href="/admin-security" className="acct-action">Administrator verification <ArrowRight size={17}/></Link>}
        </SettingsPanel>
      </section>
      <section className="prefs-group" aria-labelledby="account-experience-title"><h2 id="account-experience-title">Personal preferences</h2>
        <SettingsLink id="account-notifications" title="Notification preferences" description="Email, device push, WhatsApp and birthday alerts" icon={<Bell size={22}/>} href="/dashboard/notifications/preferences"/>
        <SettingsPanel id="account-accessibility" title="Appearance & accessibility" description="Theme, language, text size, contrast and motion" icon={<Accessibility size={22}/>}>
          <AppearanceTheme/><Link href="/help/accessibility" className="acct-action">Accessibility and language controls <ArrowRight size={17}/></Link>
        </SettingsPanel>
        <SettingsPanel id="account-devices" title="App & installation" description="Install the app or check installation status" icon={<Smartphone size={22}/>}><InstallClubApp compact/></SettingsPanel>
      </section>
      <section className="prefs-group" aria-labelledby="account-support-title"><h2 id="account-support-title">Support</h2><SettingsLink title="Help & support" description="Find guidance for using the club portal" icon={<HelpCircle size={22}/>} href="/dashboard/help"/></section>
    </div></main>
  </>;
}
