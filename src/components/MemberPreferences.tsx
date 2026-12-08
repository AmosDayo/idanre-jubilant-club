"use client";

import { FormEvent, useState } from "react";
import { Save } from "lucide-react";
import { createClient } from "@/lib/supabase/client";

type Preferences = {
  directory_visible: boolean;
  share_avatar: boolean;
  share_bio: boolean;
  share_occupation: boolean;
  share_join_date: boolean;
  share_progress: boolean;
  email_notifications_enabled: boolean;
};

const preferenceFields: Array<{ key: keyof Preferences; label: string; description: string }> = [
  { key: "directory_visible", label: "Show my name in the member directory", description: "When off, only you and administrators can open your member profile." },
  { key: "share_avatar", label: "Show my profile photo", description: "Your name remains visible while your photo stays private." },
  { key: "share_bio", label: "Share my introduction", description: "Let other members read the short introduction on your profile." },
  { key: "share_occupation", label: "Share my occupation", description: "Show your occupation in the directory and member profile." },
  { key: "share_join_date", label: "Share when I joined", description: "Show your membership start date to other members." },
  { key: "share_progress", label: "Share club activity milestones", description: "Share only attendance, meetings, projects, and community service. Financial activity is never included." },
  { key: "email_notifications_enabled", label: "Email me club updates", description: "Receive event and announcement emails. In-app notifications stay on." }
];

export default function MemberPreferences({ memberId, initial }: { memberId: string; initial: Preferences }) {
  const [preferences, setPreferences] = useState(initial);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  function update(key: keyof Preferences, value: boolean) {
    setPreferences((current) => ({ ...current, [key]: value }));
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setError("");
    setNotice("");
    try {
      const supabase = createClient();
      const { data: { user }, error: authError } = await supabase.auth.getUser();
      if (authError || !user || user.id !== memberId) throw authError || new Error("Sign in again to update your preferences.");
      const { error: saveError } = await supabase.from("profiles").update(preferences).eq("id", memberId);
      if (saveError) throw saveError;
      setNotice("Your privacy and notification preferences are saved.");
    } catch (failure) {
      console.error("Unable to save member preferences.", failure);
      setError("Your preferences could not be saved. Check that the latest database schema is installed, then try again.");
    } finally {
      setSaving(false);
    }
  }

  return <form onSubmit={save} className="space-y-5">
    <div className="divide-y divide-slate-100">
      {preferenceFields.map(({ key, label, description }) => <label key={key} className="flex cursor-pointer items-start justify-between gap-5 py-4 first:pt-0 last:pb-0">
        <span><span className="block text-sm font-semibold text-[#102b3f]">{label}</span><span className="mt-1 block max-w-2xl text-sm leading-6 text-slate-600">{description}</span></span>
        <input type="checkbox" className="mt-1 h-5 w-5 shrink-0 accent-[#075e4b]" checked={preferences[key]} onChange={(event) => update(key, event.target.checked)}/>
      </label>)}
    </div>
    {error && <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{error}</p>}
    {notice && <p role="status" className="text-sm text-emerald-800">{notice}</p>}
    <button disabled={saving} className="btn btn-primary disabled:opacity-60"><Save size={16}/>{saving ? "Saving…" : "Save preferences"}</button>
  </form>;
}
