import type { SupabaseClient } from "@supabase/supabase-js";
import { loadAllDirectoryMembers } from "./member-directory";
export type DirectoryMember = { id: string; full_name: string; role: string; membership_status: string };
export function loadActiveDirectory(db: SupabaseClient) {
  return loadAllDirectoryMembers((from: number, to: number) =>
    db.from("member_directory").select("id,full_name,role,membership_status", { count: "exact" })
      .in("membership_status", ["Active", "Dues Paid"])
      .order("full_name").order("id").range(from, to)
  );
}
