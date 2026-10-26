"use client";

import Image from "next/image";
import { FormEvent, useState } from "react";
import { Camera, X } from "lucide-react";
import { createClient } from "@/lib/supabase/client";

type Props = { memberId: string; initial: { phone: string | null; bio: string | null; occupation: string | null; home_address: string | null; avatar_url: string | null } };

export default function ProfileEditor({ memberId, initial }: Props) {
  const [open, setOpen] = useState(false);
  const [profile, setProfile] = useState(initial);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setError("");
    setNotice("");
    const supabase = createClient();
    try {
      const { error: saveError } = await supabase.from("profiles").update({
        phone: profile.phone,
        bio: profile.bio,
        occupation: profile.occupation,
        home_address: profile.home_address,
        avatar_url: profile.avatar_url
      }).eq("id", memberId);
      if (saveError) throw saveError;
      setNotice("Your profile has been updated.");
      setOpen(false);
      window.location.reload();
    } catch (failure) {
      console.error("Unable to update member profile.", failure);
      setError("Your profile could not be saved. Please try again.");
    } finally {
      setSaving(false);
    }
  }

  async function uploadAvatar(file: File | undefined) {
    if (!file) return;
    if (!file.type.startsWith("image/") || file.size > 5 * 1024 * 1024) {
      setError("Choose an image smaller than 5 MB.");
      return;
    }
    setError("");
    setSaving(true);
    const supabase = createClient();
    const extension = file.name.split(".").pop()?.replace(/[^a-zA-Z0-9]/g, "") || "jpg";
    const path = `${memberId}/avatar.${extension}`;
    try {
      const { error: uploadError } = await supabase.storage.from("member-avatars").upload(path, file, { upsert: true, contentType: file.type });
      if (uploadError) throw uploadError;
      const { data } = supabase.storage.from("member-avatars").getPublicUrl(path);
      setProfile((current) => ({ ...current, avatar_url: `${data.publicUrl}?v=${Date.now()}` }));
    } catch (failure) {
      console.error("Unable to upload member avatar.", failure);
      setError("The profile photo could not be uploaded.");
    } finally {
      setSaving(false);
    }
  }

  return <>
    <div className="flex flex-wrap items-center gap-3">
      <button type="button" onClick={() => setOpen(true)} className="btn btn-outline">Edit profile</button>
      {notice && <span role="status" className="text-sm text-emerald-700">{notice}</span>}
    </div>
    {open && <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#102b3f]/60 p-4" role="dialog" aria-modal="true" aria-labelledby="profile-editor-title">
      <form onSubmit={save} className="max-h-[90vh] w-full max-w-xl space-y-5 overflow-y-auto rounded-3xl bg-white p-6 shadow-2xl sm:p-8">
        <div className="flex items-start justify-between gap-4"><div><div className="eyebrow">Your membership</div><h2 id="profile-editor-title" className="serif mt-2 text-3xl text-[#102b3f]">Edit profile</h2></div><button type="button" onClick={() => setOpen(false)} aria-label="Close profile editor" className="rounded-xl p-2 hover:bg-slate-100"><X size={20}/></button></div>
        <div className="flex items-center gap-4"><div className="relative flex h-20 w-20 items-center justify-center overflow-hidden rounded-full bg-[#e8f1ec] text-2xl text-[#075e4b]">{profile.avatar_url ? <Image src={profile.avatar_url} alt="Your profile photo" fill sizes="80px" className="object-cover"/> : "IJ"}</div><label className="btn btn-outline cursor-pointer"><Camera size={16}/>Change photo<input className="sr-only" type="file" accept="image/jpeg,image/png,image/webp,image/avif" onChange={(event) => void uploadAvatar(event.target.files?.[0])}/></label></div>
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="text-sm font-medium">Phone<input className="field mt-2" autoComplete="tel" maxLength={40} value={profile.phone || ""} onChange={(event) => setProfile((current) => ({ ...current, phone: event.target.value }))}/></label>
          <label className="text-sm font-medium">Occupation<input className="field mt-2" autoComplete="organization-title" maxLength={120} value={profile.occupation || ""} onChange={(event) => setProfile((current) => ({ ...current, occupation: event.target.value }))}/></label>
          <label className="text-sm font-medium sm:col-span-2">Short introduction<textarea className="field mt-2 min-h-24" maxLength={600} value={profile.bio || ""} onChange={(event) => setProfile((current) => ({ ...current, bio: event.target.value }))}/></label>
          <label className="text-sm font-medium sm:col-span-2">Home address<textarea className="field mt-2 min-h-20" autoComplete="street-address" maxLength={300} value={profile.home_address || ""} onChange={(event) => setProfile((current) => ({ ...current, home_address: event.target.value }))}/></label>
        </div>
        {error && <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{error}</p>}
        <div className="flex justify-end gap-3"><button type="button" onClick={() => setOpen(false)} className="btn btn-outline">Cancel</button><button disabled={saving} className="btn btn-primary disabled:opacity-60">{saving ? "Saving…" : "Save profile"}</button></div>
      </form>
    </div>}
  </>;
}
