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

  return <div className="mx-auto max-w-7xl px-5 py-9">
    <h1 className="serif text-4xl text-slate-900">Administrator audit history</h1>
    <p className="mt-2 text-slate-600">Recent changes are recorded with the administrator, record, and field names. Private before-and-after values are not stored.</p>
    <section className="panel mt-7 overflow-hidden">
      {!entries?.length
        ? <p className="px-6 py-10 text-center text-sm text-slate-600">No administrator changes have been recorded yet.</p>
        : <div className="overflow-x-auto">
          <table className="w-full min-w-[760px] text-left text-sm">
            <caption className="sr-only">Latest 100 administrator actions</caption>
            <thead className="bg-slate-50 text-xs uppercase tracking-wider text-slate-700"><tr>
              <th scope="col" className="px-5 py-4">When</th><th scope="col" className="px-5 py-4">Administrator</th><th scope="col" className="px-5 py-4">Action</th><th scope="col" className="px-5 py-4">Record</th><th scope="col" className="px-5 py-4">Fields</th>
            </tr></thead>
            <tbody>{(entries as AuditEntry[]).map((entry) => <tr key={entry.id} className="border-t border-slate-100 align-top">
              <td className="whitespace-nowrap px-5 py-4 text-slate-600"><time dateTime={entry.created_at}>{new Date(entry.created_at).toLocaleString()}</time></td>
              <td className="px-5 py-4 font-medium text-slate-800">{entry.actor_name}</td>
              <td className="px-5 py-4"><span className="rounded-full bg-amber-50 px-2.5 py-1 text-xs font-semibold text-amber-900">{entry.action}</span></td>
              <td className="px-5 py-4"><p className="font-medium text-slate-800">{entry.entity_label || entry.entity_id || "Record"}</p><p className="mt-1 text-xs text-slate-500">{entry.entity_type}</p></td>
              <td className="max-w-sm px-5 py-4 text-slate-600">{entry.changed_fields?.length ? entry.changed_fields.join(", ") : "—"}</td>
            </tr>)}</tbody>
          </table>
        </div>}
    </section>
  </div>;
}
