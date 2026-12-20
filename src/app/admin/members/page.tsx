import { loadAllDirectoryMembers } from "@/app/dashboard/office/member-directory";
import {UsersRound} from "lucide-react";
import AdminMembers from "@/components/AdminMembers";
import MemberTestAccounts from "@/components/MemberTestAccounts";
import { createClient } from "@/lib/supabase/server";

export default async function AdminMembersPage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const { tab } = await searchParams;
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
  return <main className="pd-page premium-admin pd-members mx-auto max-w-7xl px-5 py-9"><header className="premium-hero"><div><div className="premium-kicker">MEMBERSHIP ADMINISTRATION</div><h1>Member directory</h1><p>Invite members, manage membership status and roles, and inspect individual progress.</p></div><div className="premium-hero-emblem"><UsersRound size={42}/></div></header><section className="premium-panel pd-register"><AdminMembers initialMembers={(members || []).map((m: {id:string; full_name:string|null; email:string|null; phone:string|null; role:string; membership_status:string|null; join_date:string|null}) => ({...m, club_position: positions.get(m.id) || null}))} initialTestAccountIds={testAccountIds} configuredPositions={Array.isArray(catalog.data) ? catalog.data : []} currentUserId={user?.id || ""}/></section>
    <MemberTestAccounts initiallyOpen={tab === "test-accounts"} />
  </main>;
}
