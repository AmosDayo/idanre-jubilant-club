import { SiteText } from "@/components/SiteLanguage";
import InstallClubApp from "@/components/InstallClubApp";
import { displayClubPosition } from "@/lib/club-position";
import { Settings as PageIcon } from "lucide-react";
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
        className="min-h-screen bg-[#f7f7f2]"
      >
        <div className="mx-auto max-w-4xl px-5 py-9"><InstallClubApp/>
          <div className="portal-hero">
            <PageIcon size={25} />
            <div className="eyebrow">Account preferences</div>
            <h1
              id="settings-title"
              tabIndex={-1}
              className="serif mt-2 text-4xl text-[#102b3f]"
            >
              Profile settings
            </h1>
            <span className="club-position-badge">{displayClubPosition(positionRecord?.club_position)}</span>
          </div>
          <p className="mt-2 text-slate-500">
            Control what fellow members can see and how the club reaches you.
          </p>
          <div className="mt-4 flex flex-wrap gap-2">
            <Link className="btn btn-outline" href="/help/accessibility"><SiteText>Accessibility settings</SiteText></Link>
            <Link className="btn btn-outline" href="/dashboard/help"><SiteText>Help</SiteText></Link>
          </div>
          <section className="panel mt-6 p-6 sm:p-8 settings-profile-panel"><div className="eyebrow">Your account</div><h2 className="serif text-2xl mb-4">Personal information</h2>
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
          <section className="panel mt-6 p-6 sm:p-8">
            <h2 className="serif text-2xl text-[#102b3f]">
              Personal privacy settings
            </h2>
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
          <section className="panel mt-6 p-6 sm:p-8"><div className="eyebrow">Communications</div><h2 className="serif text-2xl mt-2">Notification preferences</h2><p className="mt-2 text-sm leading-6 text-slate-600">Manage email, WhatsApp and device delivery in one dedicated place.</p><Link href="/dashboard/notifications/preferences" className="btn btn-primary mt-4">Manage notification preferences</Link></section>
        </div>
      </main>
    </>
  );
}
