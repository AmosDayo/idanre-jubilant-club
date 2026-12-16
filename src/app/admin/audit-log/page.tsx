import AuditTrail from "@/components/AuditTrail";
import { createClient } from "@/lib/supabase/server";

type AuditEntry = {
  id: number;
  actor_name: string;
  action: string;
  entity_type: string;
  entity_id: string | null;
  entity_label: string | null;
  changed_fields: string[];
  created_at: string;
};

export default async function AdminAuditLogPage() {
  const supabase = await createClient();
  const { data: entries, error } = await supabase
    .from("admin_audit_log")
    .select("id,actor_name,action,entity_type,entity_id,entity_label,changed_fields,created_at")
    .order("created_at", { ascending: false })
    .limit(100);
  if (error) {
    console.error("Unable to load administrator audit history.", error);
    throw new Error("Unable to load administrator audit history.");
  }

  return <AuditTrail entries={(entries || []) as AuditEntry[]} />;
}
