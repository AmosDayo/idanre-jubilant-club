import { loadAllDirectoryMembers } from "@/app/dashboard/office/member-directory";
import {UsersRound} from "lucide-react";
import AdminMemberInvitation from "@/components/AdminMemberInvitation";
import MembershipWorkspaceTabs from "@/components/MembershipWorkspaceTabs";
import { SiteText } from "@/components/SiteLanguage";
import AdminMembers from "@/components/AdminMembers";
import MemberTestAccounts from "@/components/MemberTestAccounts";
import { createClient } from "@/lib/supabase/server";

export default async function AdminMembersPage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const { tab } = await searchParams;
  const activeTab = tab === "invitations" || tab === "test-accounts" ? tab : "members";
  const header = (
    <header className="premium-hero">
      <div className="min-w-0">
        <h1><SiteText>Membership management</SiteText></h1>
        <p>Manage members, review applications, and send invitations.</p>
      </div>
      <div className="premium-hero-emblem"><UsersRound size={42} aria-hidden="true" /></div>
    </header>
  );
  if (activeTab !== "members") {
    return (
      <div className="pd-page premium-admin pd-members mx-auto max-w-7xl px-4 py-7 sm:px-5 sm:py-9">
        {header}
        <MembershipWorkspaceTabs active={activeTab} />
        {activeTab === "invitations" ? <AdminMemberInvitation /> : <MemberTestAccounts initiallyOpen />}
      </div>
    );
  }

  const supabase = await createClient();
  const [{ data: { user } }, { data: members, error }, directory, catalog, testRegister] = await Promise.all([
    supabase.auth.getUser(),
    loadAllDirectoryMembers((from: number, to: number) => supabase.from("profiles").select("id,full_name,email,phone,role,membership_status,join_date,membership_number", { count: "exact" }).order("full_name").order("id").range(from,to)),
    loadAllDirectoryMembers((from: number, to: number) => supabase.from("member_directory").select("id,club_position", {count:"exact"}).order("id").range(from,to)),
    supabase.rpc("club_role_list"),
    supabase.rpc("club_test_mode", { op: "list" })
  ]);
  if (error || directory.error) {
    console.error("Unable to load administrator member directory.", error);
    throw new Error("Unable to load member management.");
  }

  const accounts = testRegister.data?.accounts;
  const testAccountIds = !testRegister.error && Array.isArray(accounts) &&
    accounts.every((account: unknown) => account !== null && typeof account === "object" && "id" in account && typeof account.id === "string")
    ? accounts.map((account: { id: string }) => account.id)
    : null;

  const positions = new Map<string,string>((directory.data || []).map((p: {id:string;club_position:string}) => [p.id,p.club_position]));
  return (
    <div className="pd-page premium-admin pd-members mx-auto max-w-7xl px-4 py-7 sm:px-5 sm:py-9">
      {header}
      <MembershipWorkspaceTabs active="members" />
      <section className="premium-panel pd-register">
        <AdminMembers
          initialMembers={(members || []).map((member) => ({ ...member, club_position: positions.get(member.id) || null }))}
          initialTestAccountIds={testAccountIds}
          configuredPositions={Array.isArray(catalog.data) ? catalog.data : []}
          currentUserId={user?.id || ""}
        />
      </section>
    </div>
  );
}
