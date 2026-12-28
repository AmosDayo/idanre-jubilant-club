"use client";

import { FormEvent, useState } from "react";
import { Save } from "lucide-react";
import { createClient } from "@/lib/supabase/client";

type Preferences = {
  share_avatar: boolean;
  share_bio: boolean;
  share_occupation: boolean;
  email_notifications_enabled: boolean;
};

const sharingFields: Array<{
  key: keyof Omit<Preferences, "email_notifications_enabled">;
  label: string;
  description: string;
}> = [
  {
    key: "share_avatar",
    label: "Show my profile photo",
    description: "Your name remains visible while your photo stays private.",
  },
  {
    key: "share_bio",
    label: "Share my introduction",
    description:
      "Let other members read the short introduction on your profile.",
  },
  {
    key: "share_occupation",
    label: "Share my occupation",
    description: "Show your occupation in the directory and member profile.",
  },
];
const notificationFields: Array<{
  key: "email_notifications_enabled";
  label: string;
  description: string;
}> = [
  {
    key: "email_notifications_enabled",
    label: "Email me club updates",
    description:
      "Receive event, announcement, meeting and generic financial update emails at your verified account address. In-app notifications stay on.",
  },
];

export default function MemberPreferences({
  memberId,
  initial,
  privacyOnly = false,
}: {
  memberId: string;
  initial: Preferences;
  privacyOnly?: boolean;
}) {
  const [preferences, setPreferences] = useState(initial);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  function update(key: keyof Preferences, value: boolean) {
    setPreferences((current) => ({ ...current, [key]: value }));
  }

  function renderFields(
    fields: Array<{
      key: keyof Preferences;
      label: string;
      description: string;
    }>,
  ) {
    return (
      <div className="divide-y divide-slate-100">
        {fields.map(({ key, label, description }) => (
          <label
            key={key}
            className="flex cursor-pointer items-start justify-between gap-5 py-4 first:pt-0 last:pb-0"
          >
            <span>
              <span className="block text-sm font-semibold text-[#102b3f]">
                {label}
              </span>
              <span className="mt-1 block max-w-2xl text-sm leading-6 text-slate-600">
                {description}
              </span>
            </span>
            <input
              type="checkbox"
              className="mt-1 h-5 w-5 shrink-0 cursor-pointer accent-[#075e4b]"
              checked={preferences[key]}
              onChange={(event) => update(key, event.target.checked)}
            />
          </label>
        ))}
      </div>
    );
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setError("");
    setNotice("");
    try {
      const supabase = createClient();
      const {
        data: { user },
        error: authError,
      } = await supabase.auth.getUser();
      if (authError || !user || user.id !== memberId)
        throw (
          authError || new Error("Sign in again to update your preferences.")
        );
      const { error: saveError } = await supabase
        .from("profiles")
        .update(privacyOnly ? {share_avatar:preferences.share_avatar,share_bio:preferences.share_bio,share_occupation:preferences.share_occupation} : preferences)
        .eq("id", memberId);
      if (saveError) throw saveError;
      setNotice(privacyOnly ? "Your privacy preferences are saved." : "Your privacy and notification preferences are saved.");
    } catch (failure) {
      console.error("Unable to save member preferences.", failure);
      setError(
        "Your preferences could not be saved. Check that the latest database schema is installed, then try again.",
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={save} className="space-y-5">
      <fieldset className="space-y-4">
        <legend className="text-sm font-semibold text-[#102b3f]">
          Personal privacy settings
        </legend>
        {renderFields(sharingFields)}
      </fieldset>
      {!privacyOnly&&<fieldset className="space-y-4 border-t border-slate-100 pt-5">
        <legend className="text-sm font-semibold text-[#102b3f]">
          Notifications
        </legend>
        {renderFields(notificationFields)}
      </fieldset>}
      {error && (
        <p
          role="alert"
          className="rounded-xl bg-red-50 p-3 text-sm text-red-700"
        >
          {error}
        </p>
      )}
      {notice && (
        <p role="status" className="text-sm text-emerald-800">
          {notice}
        </p>
      )}
      <button disabled={saving} className="btn btn-primary disabled:opacity-60">
        <Save size={16} />
        {saving ? "Saving…" : "Save preferences"}
      </button>
    </form>
  );
}
