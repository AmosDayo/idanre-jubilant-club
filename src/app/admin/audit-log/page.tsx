import AuditTrail, { type AuditEntry } from "@/components/AuditTrail";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export default async function AdminAuditLogPage() {
  const supabase = await createClient();
  const [audit, roster] = await Promise.all([
    supabase.from("admin_audit_log")
      .select("id,actor_id,actor_name,action,entity_type,entity_id,entity_label,changed_fields,created_at")
      .order("created_at", { ascending: false }).order("id", { ascending: false }).limit(100),
    supabase.from("profiles").select("id", { count: "exact", head: true }).eq("role", "admin"),
  ]);
  if (audit.error) {
    console.error("Unable to load administrator audit history.", audit.error);
    throw new Error("Unable to load administrator audit history.");
  }
  const entries = (audit.data || []) as AuditEntry[];
  const ids = Array.from(new Set(entries.map(entry => entry.actor_id).filter(Boolean)));
  const actorProfiles = ids.length ? await supabase.from("profiles").select("id,role").in("id", ids) : { data: [], error: null };
  const actors = actorProfiles.error ? null : Object.fromEntries((actorProfiles.data || []).map(profile => [profile.id, profile.role]));
  return <AuditTrail entries={entries} currentAdministrators={roster.error ? null : roster.count} actorRoles={actors} />;
}
