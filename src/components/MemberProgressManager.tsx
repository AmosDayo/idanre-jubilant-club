"use client";

import { FormEvent, useState } from "react";
import { Plus } from "lucide-react";
import { createClient } from "@/lib/supabase/client";

export type ProgressEntry = { id: string; entry_type: string; title: string; description: string | null; amount: number | null; status: string; occurred_on: string };

const entryTypes = [
  ["annual_dues", "Annual dues"], ["event_levy", "Event levy"], ["donation", "Donation"],
  ["attendance", "Attendance"], ["meeting", "Meeting"], ["project", "Project"], ["community_service", "Community service"]
];

export default function MemberProgressManager({ memberId, initialEntries, readOnly = false }: { memberId: string; initialEntries: ProgressEntry[]; readOnly?: boolean }) {
  const [entries, setEntries] = useState(initialEntries);
  const [type, setType] = useState("annual_dues");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [amount, setAmount] = useState("");
  const [status, setStatus] = useState("Paid");
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  async function addEntry(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setError("");
    const supabase = createClient();
    try {
      const { data: { user }, error: authError } = await supabase.auth.getUser();
      if (authError || !user) throw authError || new Error("Sign in again.");
      const { data, error: insertError } = await supabase.from("member_progress").insert({
        member_id: memberId, entry_type: type, title: title.trim(), description: description.trim() || null,
        amount: amount ? Number(amount) : null, status, occurred_on: date, created_by: user.id
      }).select("id,entry_type,title,description,amount,status,occurred_on").single();
      if (insertError) throw insertError;
      setEntries((current) => [data as ProgressEntry, ...current]);
      setTitle("");
      setDescription("");
      setAmount("");
    } catch (failure) {
      console.error("Unable to add member progress.", failure);
      setError("The entry could not be recorded.");
    } finally {
      setSaving(false);
    }
  }

  async function updateStatus(entry: ProgressEntry, nextStatus: string) {
    const supabase = createClient();
    try {
      const { error: updateError } = await supabase.from("member_progress").update({ status: nextStatus }).eq("id", entry.id);
      if (updateError) throw updateError;
      setEntries((current) => current.map((item) => item.id === entry.id ? { ...item, status: nextStatus } : item));
    } catch (failure) {
      console.error("Unable to update member progress.", failure);
      setError("The entry status could not be updated.");
    }
  }

  return <div className="space-y-6">
    {!readOnly && <form onSubmit={addEntry} className="grid gap-4 rounded-2xl bg-slate-50 p-5 md:grid-cols-2">
      <label className="text-sm font-medium">Progress type<select className="field mt-2" value={type} onChange={(event) => setType(event.target.value)}>{entryTypes.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
      <label className="text-sm font-medium">Description<input className="field mt-2" required maxLength={180} value={title} onChange={(event) => setTitle(event.target.value)}/></label>
      <label className="text-sm font-medium">Amount (optional)<input className="field mt-2" type="number" min="0" step="0.01" value={amount} onChange={(event) => setAmount(event.target.value)}/></label>
      <label className="text-sm font-medium">Date<input className="field mt-2" required type="date" value={date} onChange={(event) => setDate(event.target.value)}/></label>
      <label className="text-sm font-medium">Status<select className="field mt-2" value={status} onChange={(event) => setStatus(event.target.value)}><option>Paid</option><option>Pending</option><option>Overdue</option><option>Completed</option><option>Recorded</option></select></label>
      <label className="text-sm font-medium">Notes<input className="field mt-2" maxLength={500} value={description} onChange={(event) => setDescription(event.target.value)}/></label>
      {error && <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700 md:col-span-2">{error}</p>}
      <button disabled={saving} className="btn btn-primary w-fit disabled:opacity-60"><Plus size={16}/>{saving ? "Recording…" : "Add progress entry"}</button>
    </form>}
    <div className="overflow-x-auto"><table className="w-full text-left text-sm"><thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500"><tr><th className="px-4 py-3">Activity</th><th className="px-4 py-3">Date</th><th className="px-4 py-3">Amount</th><th className="px-4 py-3">Status</th></tr></thead><tbody>{entries.map((entry) => <tr key={entry.id} className="border-t border-slate-100"><td className="px-4 py-3"><span className="font-medium">{entry.title}</span><span className="mt-1 block text-xs capitalize text-slate-500">{entry.entry_type.replaceAll("_", " ")}{entry.description ? ` · ${entry.description}` : ""}</span></td><td className="px-4 py-3 whitespace-nowrap text-slate-500">{entry.occurred_on}</td><td className="px-4 py-3">{entry.amount == null ? "—" : new Intl.NumberFormat("en-NG", { style: "currency", currency: "NGN" }).format(entry.amount)}</td><td className="px-4 py-3">{readOnly ? <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-medium">{entry.status}</span> : <select aria-label={`Change ${entry.title} status`} className="field !w-auto !py-2" value={entry.status} onChange={(event) => void updateStatus(entry, event.target.value)}>{["Paid","Pending","Overdue","Completed","Recorded"].map((value) => <option key={value}>{value}</option>)}</select>}</td></tr>)}{entries.length === 0 && <tr><td colSpan={4} className="px-4 py-10 text-center text-slate-500">There are no recorded progress entries yet.</td></tr>}</tbody></table></div>
  </div>;
}
