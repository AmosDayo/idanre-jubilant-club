"use client";

import Image from "next/image";
import {useRouter} from "next/navigation";
import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import { Camera, X } from "lucide-react";
import { createClient } from "@/lib/supabase/client";

type MemberProfile = {
  full_name: string;
  phone: string | null;
  bio: string | null;
  occupation: string | null;
  home_address: string | null;
  avatar_url: string | null;
  date_of_birth: string | null;
  gender: string | null;
  marital_status: string | null;
  nationality: string | null;
  state_of_origin: string | null;
  local_government: string | null;
  emergency_contact_name: string | null;
  emergency_contact_phone: string | null;
};

type Props = { memberId: string; initial: MemberProfile; initialAvatarPreviewUrl?: string | null };

const emptyProfile: MemberProfile = {
  full_name: "",
  phone: null,
  bio: null,
  occupation: null,
  home_address: null,
  avatar_url: null,
  date_of_birth: null,
  gender: null,
  marital_status: null,
  nationality: null,
  state_of_origin: null,
  local_government: null,
  emergency_contact_name: null,
  emergency_contact_phone: null
};

export default function ProfileEditor({ memberId, initial, initialAvatarPreviewUrl = null }: Props) {
  const router=useRouter();
  const [open, setOpen] = useState(false);
  const [profile, setProfile] = useState<MemberProfile>({ ...emptyProfile, ...initial });
  const [avatarPreviewUrl, setAvatarPreviewUrl] = useState(initialAvatarPreviewUrl);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const triggerRef = useRef<HTMLButtonElement>(null);
  const dialogRef = useRef<HTMLFormElement>(null);

  useEffect(() => {
    if (open) dialogRef.current?.querySelector<HTMLElement>("input, textarea, select, button")?.focus();
  }, [open]);

  function closeEditor() {
    setOpen(false);
    triggerRef.current?.focus();
  }

  function handleDialogKeyDown(event: KeyboardEvent<HTMLFormElement>) {
    if (event.key === "Escape") {
      if(saving){event.preventDefault();return;}
      event.preventDefault();
      closeEditor();
      return;
    }
    if (event.key !== "Tab") return;
    const focusable = dialogRef.current?.querySelectorAll<HTMLElement>(
      'button:not([disabled]), input:not([disabled]), textarea:not([disabled]), select:not([disabled]), a[href]'
    );
    if (!focusable?.length) return;
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    if (!dialogRef.current?.contains(document.activeElement)) {
      event.preventDefault();
      first.focus();
    } else if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  }

  function update<K extends keyof MemberProfile>(key: K, value: MemberProfile[K]) {
    setProfile((current) => ({ ...current, [key]: value }));
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if(saving)return;
    setSaving(true);
    setError("");
    setNotice("");
    const supabase = createClient();
    try {
      const { error: saveError } = await supabase.from("profiles").update({
        full_name: profile.full_name.trim(),
        phone: profile.phone?.trim() || null,
        bio: profile.bio?.trim() || null,
        occupation: profile.occupation?.trim() || null,
        home_address: profile.home_address?.trim() || null,
        avatar_url: profile.avatar_url,
        date_of_birth: profile.date_of_birth || null,
        gender: profile.gender || null,
        marital_status: profile.marital_status || null,
        nationality: profile.nationality?.trim() || null,
        state_of_origin: profile.state_of_origin?.trim() || null,
        local_government: profile.local_government?.trim() || null,
        emergency_contact_name: profile.emergency_contact_name?.trim() || null,
        emergency_contact_phone: profile.emergency_contact_phone?.trim() || null
      }).eq("id", memberId);
      if (saveError) throw saveError;
      setNotice("Your profile has been updated.");
      closeEditor();
      router.refresh();
      window.dispatchEvent(new Event("club-members-changed"));
    } catch (failure) {
      console.error("Unable to update member profile.", failure);
      setError("Your profile could not be saved. Check your details and connection, then try again.");
    } finally {
      setSaving(false);
    }
  }

  async function uploadAvatar(file: File | undefined) {
    if (!file) return;
    if (!["image/jpeg","image/png","image/webp","image/avif"].includes(file.type) || file.size > 5 * 1024 * 1024) {
      setError("Choose a JPG, PNG, WebP or AVIF image smaller than 5 MB.");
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
      const { data, error: signedUrlError } = await supabase.storage.from("member-avatars").createSignedUrl(path, 60 * 60);
      if (signedUrlError) throw signedUrlError;
      update("avatar_url", path);
      setAvatarPreviewUrl(data.signedUrl);
    } catch (failure) {
      console.error("Unable to upload member avatar.", failure);
      setError("The profile photo could not be uploaded.");
    } finally {
      setSaving(false);
    }
  }

  return <>
    <div className="flex flex-wrap items-center gap-3">
      <button ref={triggerRef} type="button" aria-haspopup="dialog" aria-expanded={open} onClick={() => { setError(""); setOpen(true); }} className="btn btn-outline">Edit profile details</button>
      {notice && <span role="status" className="text-sm text-emerald-700">{notice}</span>}
    </div>
    {open && <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto overscroll-contain bg-[#102b3f]/60 p-3 pt-[max(0.75rem,env(safe-area-inset-top))] pb-[calc(0.75rem+env(safe-area-inset-bottom))] sm:items-center sm:p-4" role="dialog" aria-modal="true" aria-labelledby="profile-editor-title">
      <form ref={dialogRef} onKeyDown={handleDialogKeyDown} onSubmit={save} style={{ maxHeight: "calc(100dvh - env(safe-area-inset-top) - env(safe-area-inset-bottom) - 1.5rem)" }} className="prefs-profile-editor my-auto w-full max-w-3xl space-y-5 overflow-y-auto overscroll-contain rounded-3xl bg-white p-4 shadow-2xl sm:space-y-6 sm:p-8">
        <div className="flex items-start justify-between gap-4"><div><div className="eyebrow">Your membership</div><h2 id="profile-editor-title" className="serif mt-2 text-3xl text-[#102b3f]">Personal profile details</h2><p className="mt-2 text-sm text-slate-500">Your contact and emergency details are visible only to you and club administrators.</p></div>        <button type="button" onClick={closeEditor} disabled={saving} aria-label="Close profile editor" className="rounded-xl p-2 hover:bg-slate-100"><X size={20}/></button></div>
        <div className="flex items-center gap-4"><div className="relative flex h-20 w-20 items-center justify-center overflow-hidden rounded-full bg-[#e8f1ec] text-2xl text-[#075e4b]">{avatarPreviewUrl ? <Image src={avatarPreviewUrl} alt="Your profile photo" fill sizes="80px" className="object-cover"/> : "IJ"}</div><label className="btn btn-outline cursor-pointer"><Camera size={16}/>Change photo<input className="sr-only" type="file" accept="image/jpeg,image/png,image/webp,image/avif" onChange={(event) => void uploadAvatar(event.target.files?.[0])}/></label></div>
        <fieldset className="space-y-4"><legend className="mb-3 text-sm font-semibold text-[#102b3f]">Identity</legend><div className="grid gap-4 sm:grid-cols-2">
          <label className="text-sm font-medium">Full name<input className="field mt-2" autoComplete="name" required minLength={2} maxLength={160} value={profile.full_name} onChange={(event) => update("full_name", event.target.value)}/></label>
          <label className="text-sm font-medium">Date of birth<input className="field mt-2" type="date" autoComplete="bday" max={new Date().toISOString().slice(0, 10)} value={profile.date_of_birth || ""} onChange={(event) => update("date_of_birth", event.target.value)}/></label>
        </div></fieldset>
        <fieldset className="space-y-4"><legend className="mb-3 text-sm font-semibold text-[#102b3f]">Demographic details (optional)</legend><div className="grid gap-4 sm:grid-cols-2">
          <label className="text-sm font-medium">Gender<select className="field mt-2" value={profile.gender || ""} onChange={(event) => update("gender", event.target.value || null)}><option value="">Prefer not to say</option><option>Female</option><option>Male</option><option>Non-binary</option><option>Self-describe</option></select></label>
          <label className="text-sm font-medium">Marital status<select className="field mt-2" value={profile.marital_status || ""} onChange={(event) => update("marital_status", event.target.value || null)}><option value="">Prefer not to say</option><option>Single</option><option>Married</option><option>Separated</option><option>Divorced</option><option>Widowed</option></select></label>
          <label className="text-sm font-medium">Nationality<input className="field mt-2" autoComplete="country-name" maxLength={100} value={profile.nationality || ""} onChange={(event) => update("nationality", event.target.value)}/></label>
          <label className="text-sm font-medium">State of origin<input className="field mt-2" maxLength={100} value={profile.state_of_origin || ""} onChange={(event) => update("state_of_origin", event.target.value)}/></label>
          <label className="text-sm font-medium">Local government area<input className="field mt-2" maxLength={120} value={profile.local_government || ""} onChange={(event) => update("local_government", event.target.value)}/></label>
        </div></fieldset>
        <fieldset className="space-y-4"><legend className="mb-3 text-sm font-semibold text-[#102b3f]">Contact information</legend><div className="grid gap-4 sm:grid-cols-2">
          <label className="text-sm font-medium">Phone number<input className="field mt-2" type="tel" autoComplete="tel" required maxLength={40} value={profile.phone || ""} onChange={(event) => update("phone", event.target.value)}/></label>
          <label className="text-sm font-medium sm:col-span-2">Home address<textarea className="field mt-2 min-h-20" autoComplete="street-address" maxLength={300} value={profile.home_address || ""} onChange={(event) => update("home_address", event.target.value)}/></label>
        </div></fieldset>
        <fieldset className="space-y-4"><legend className="mb-3 text-sm font-semibold text-[#102b3f]">Personal introduction (optional)</legend><div className="grid gap-4 sm:grid-cols-2">
          <label className="text-sm font-medium">Occupation<input className="field mt-2" autoComplete="organization-title" maxLength={120} value={profile.occupation || ""} onChange={(event) => update("occupation", event.target.value)}/></label>
          <label className="text-sm font-medium sm:col-span-2">Short introduction<textarea className="field mt-2 min-h-20" maxLength={600} value={profile.bio || ""} onChange={(event) => update("bio", event.target.value)}/></label>
        </div></fieldset>
        <fieldset className="space-y-4"><legend className="mb-3 text-sm font-semibold text-[#102b3f]">Emergency contact</legend><div className="grid gap-4 sm:grid-cols-2">
          <label className="text-sm font-medium">Contact name<input className="field mt-2" autoComplete="off" maxLength={160} value={profile.emergency_contact_name || ""} onChange={(event) => update("emergency_contact_name", event.target.value)}/></label>
          <label className="text-sm font-medium">Contact phone<input className="field mt-2" type="tel" autoComplete="off" maxLength={40} value={profile.emergency_contact_phone || ""} onChange={(event) => update("emergency_contact_phone", event.target.value)}/></label>
        </div></fieldset>
        {error && <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{error}</p>}
        <div className="flex justify-end gap-3"><button type="button" onClick={closeEditor} disabled={saving} className="btn btn-outline">Cancel</button><button disabled={saving} className="btn btn-primary disabled:opacity-60">{saving ? "Saving…" : "Save profile"}</button></div>
      </form>
    </div>}
  </>;
}
