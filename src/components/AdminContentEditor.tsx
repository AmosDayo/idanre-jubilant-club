"use client";

import Image from "next/image";
import { FormEvent, useEffect, useState } from "react";
import { ImagePlus, Save } from "lucide-react";
import { createClient } from "@/lib/supabase/client";

type SiteContent = {
  heroTitle: string;
  heroTagline: string;
  heroDescription: string;
  heroImageUrl: string;
  primaryCtaLabel: string;
  primaryCtaUrl: string;
  secondaryCtaLabel: string;
  secondaryCtaUrl: string;
  aboutTitle: string;
  aboutText: string;
  aboutImageUrl: string;
  announcement: string;
  contactEmail: string;
  impactTitle: string;
  impactText: string;
  impactImageUrl: string;
  valuesTitle: string;
  values: Array<{ title: string; text: string }>;
  eventsTitle: string;
  eventsDescription: string;
  galleryTitle: string;
  galleryDescription: string;
  executivesTitle: string;
  quickLinks: Array<{ label: string; href: string }>;
  socialLinks: Record<string, string>;
  executives: Array<{ name: string; title: string; bio: string; imageUrl: string }>;
};
type TextField = keyof Pick<SiteContent, "heroTitle" | "heroTagline" | "heroDescription" | "primaryCtaLabel" | "primaryCtaUrl" | "secondaryCtaLabel" | "secondaryCtaUrl" | "aboutTitle" | "aboutText" | "announcement" | "contactEmail" | "impactTitle" | "impactText" | "valuesTitle" | "eventsTitle" | "eventsDescription" | "galleryTitle" | "galleryDescription" | "executivesTitle">;

const fields: Array<{ key: TextField; label: string; multiline?: boolean }> = [
  { key: "heroTitle", label: "Homepage headline" },
  { key: "heroTagline", label: "Hero eyebrow / tagline" },
  { key: "heroDescription", label: "Homepage introduction", multiline: true },
  { key: "primaryCtaLabel", label: "Primary button label" },
  { key: "primaryCtaUrl", label: "Primary button destination" },
  { key: "secondaryCtaLabel", label: "Secondary button label" },
  { key: "secondaryCtaUrl", label: "Secondary button destination" },
  { key: "aboutTitle", label: "About section title" },
  { key: "aboutText", label: "Club history and objectives", multiline: true },
  { key: "announcement", label: "Announcement banner", multiline: true },
  { key: "contactEmail", label: "Public contact email" },
  { key: "impactTitle", label: "Community impact heading" },
  { key: "impactText", label: "Community impact description", multiline: true },
  { key: "valuesTitle", label: "Club values section heading" },
  { key: "eventsTitle", label: "Events section heading" },
  { key: "eventsDescription", label: "Events introduction", multiline: true },
  { key: "galleryTitle", label: "Gallery section heading" },
  { key: "galleryDescription", label: "Gallery introduction", multiline: true },
  { key: "executivesTitle", label: "Leadership section heading" }
];

const socialFields = ["facebook", "x", "instagram", "whatsapp", "linkedin", "youtube"];
const emptyContent: SiteContent = {
  heroTitle: "A shared heritage. A lasting legacy.",
  heroTagline: "Unity • Progress • Service",
  heroDescription: "",
  heroImageUrl: "",
  primaryCtaLabel: "Explore membership",
  primaryCtaUrl: "/signup",
  secondaryCtaLabel: "Discover our story",
  secondaryCtaUrl: "#heritage",
  aboutTitle: "Rooted in friendship. Guided by purpose.",
  aboutText: "",
  aboutImageUrl: "",
  announcement: "",
  contactEmail: "",
  impactTitle: "Stronger, together.",
  impactText: "",
  impactImageUrl: "",
  valuesTitle: "The values we share",
  values: [
    { title: "Unity & Fellowship", text: "A lasting bond built on friendship, shared heritage and mutual support." },
    { title: "Service & Legacy", text: "Turning collective goodwill into meaningful impact for our community." },
    { title: "Trust & Accountability", text: "A culture of transparency, responsibility and respect for every member." }
  ],
  eventsTitle: "Make room for what matters.",
  eventsDescription: "Gatherings, community initiatives and shared moments keep our relationships strong.",
  galleryTitle: "Moments worth sharing.",
  galleryDescription: "A glimpse of the people, gatherings and community work that make our club special.",
  executivesTitle: "Meet our executives",
  quickLinks: [
    { label: "Our Heritage", href: "#heritage" },
    { label: "Our Values", href: "#values" },
    { label: "Events", href: "#events" },
    { label: "Gallery", href: "#gallery" }
  ],
  socialLinks: Object.fromEntries(socialFields.map((key) => [key, ""])),
  executives: []
};

type EditorSection = "content" | "media" | "settings" | "announcements";

export default function AdminContentEditor({ section = "content" }: { section?: EditorSection }) {
  const [content, setContent] = useState<SiteContent>(emptyContent);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [uploading, setUploading] = useState<string | null>(null);

  useEffect(() => {
    let mounted = true;
    async function load() {
      try {
        const supabase = createClient();
        const { data, error: loadError } = await supabase.from("site_settings").select("content").eq("id", "main").single();
        if (loadError) throw loadError;
        const value = data.content as Partial<SiteContent>;
        if (mounted) setContent({
          ...emptyContent,
          ...value,
          socialLinks: { ...emptyContent.socialLinks, ...(value.socialLinks || {}) },
          executives: Array.isArray(value.executives) ? value.executives : emptyContent.executives,
          values: Array.isArray(value.values) ? value.values : emptyContent.values,
          quickLinks: Array.isArray(value.quickLinks) ? value.quickLinks : emptyContent.quickLinks
        });
      } catch (loadFailure) {
        console.error("Unable to load club website settings.", loadFailure);
        if (mounted) setError("Website settings could not be loaded.");
      } finally {
        if (mounted) setLoading(false);
      }
    }
    void load();
    return () => { mounted = false; };
  }, []);

  function update(key: TextField, value: string) {
    setContent((current) => ({ ...current, [key]: value }));
  }

  const visibleFields = fields.filter(({ key }) => {
    if (section === "announcements") return key === "announcement";
    if (section === "settings") return key === "contactEmail";
    if (section === "media") return false;
    return key !== "announcement" && key !== "contactEmail";
  });

  async function uploadSectionImage(slot: "heroImageUrl" | "aboutImageUrl" | "impactImageUrl", file: File | undefined) {
    if (!file) return;
    if (!file.type.startsWith("image/") || file.size > 10 * 1024 * 1024) {
      setError("Choose an image file smaller than 10 MB.");
      return;
    }
    setError("");
    setUploading(slot);
    try {
      const supabase = createClient();
      const { data: { user }, error: authError } = await supabase.auth.getUser();
      if (authError || !user) throw authError || new Error("Sign in again to upload images.");
      const extension = file.name.split(".").pop()?.replace(/[^a-zA-Z0-9]/g, "") || "jpg";
      const path = `site/${slot.replace("ImageUrl", "")}-${crypto.randomUUID()}.${extension}`;
      const { error: uploadError } = await supabase.storage.from("club-media").upload(path, file, { contentType: file.type, upsert: false });
      if (uploadError) throw uploadError;
      const { data } = supabase.storage.from("club-media").getPublicUrl(path);
      const { data: settingsRow, error: settingsError } = await supabase
        .from("site_settings")
        .select("content")
        .eq("id", "main")
        .maybeSingle();
      if (settingsError) throw settingsError;
      const { error: publishError } = await supabase.from("site_settings").upsert({
        id: "main",
        content: { ...((settingsRow?.content || {}) as Partial<SiteContent>), [slot]: data.publicUrl },
        updated_by: user.id,
        updated_at: new Date().toISOString()
      });
      if (publishError) throw publishError;
      setContent((current) => ({ ...current, [slot]: data.publicUrl }));
      setNotice("Image uploaded and published to the live site.");
    } catch (failure) {
      console.error("Unable to upload homepage image.", failure);
      setError("The image could not be uploaded.");
    } finally {
      setUploading(null);
    }
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setNotice("");
    setError("");
    try {
      const supabase = createClient();
      const { data: { user }, error: authError } = await supabase.auth.getUser();
      if (authError || !user) throw authError || new Error("Sign in again to save these settings.");
      const { error: saveError } = await supabase.from("site_settings").upsert({
        id: "main",
        content,
        updated_by: user.id,
        updated_at: new Date().toISOString()
      });
      if (saveError) throw saveError;
      setNotice("Your website changes are live.");
    } catch (saveFailure) {
      console.error("Unable to save club website settings.", saveFailure);
      setError("Changes could not be saved. Please try again.");
    } finally {
      setSaving(false);
    }
  }

  if (loading) return <p className="p-6 text-sm text-slate-500" role="status">Loading website settings…</p>;

  return <form onSubmit={save} className="space-y-6">
    {visibleFields.length > 0 && <div className="grid gap-4 md:grid-cols-2">
      {visibleFields.map(({ key, label, multiline }) => <label key={key} className="scroll-mt-24 text-sm font-medium text-slate-700">
        {label}
        {multiline
          ? <textarea className="field mt-2 min-h-24 resize-y" maxLength={3000} value={content[key]} onChange={(event) => update(key, event.target.value)} />
          : <input className="field mt-2" maxLength={250} value={content[key]} onChange={(event) => update(key, event.target.value)} />}
      </label>)}
    </div>}
    {section === "media" && <fieldset className="rounded-2xl border border-slate-200 p-4">
      <legend className="px-2 text-sm font-semibold text-slate-800">Homepage images</legend>
      <p className="mb-4 text-xs text-slate-500">Upload an image (up to 10 MB) or paste a public HTTPS image URL. Uploaded images publish immediately; pasted URLs publish when saved.</p>
      <div className="grid gap-5 md:grid-cols-3">
        {([
          ["heroImageUrl", "Full-width hero background"],
          ["aboutImageUrl", "About / club history"],
          ["impactImageUrl", "Community impact"]
        ] as const).map(([key, label]) => <div key={key} className="space-y-2">
          <label className="block text-sm font-medium">{label}</label>
          {content[key] && <div className="relative aspect-video overflow-hidden rounded-xl bg-slate-100"><Image src={content[key]} alt={`${label} preview`} fill unoptimized sizes="(min-width: 768px) 30vw, 100vw" className="object-cover"/></div>}
          <input className="field" type="url" placeholder="https://…" maxLength={1000} value={content[key]} onChange={(event) => setContent((current) => ({ ...current, [key]: event.target.value }))}/>
          <label className="btn btn-outline w-fit cursor-pointer !px-3 !py-2 text-xs"><ImagePlus size={15}/>{uploading === key ? "Uploading…" : "Upload image"}<input className="sr-only" type="file" accept="image/jpeg,image/png,image/webp,image/avif" disabled={uploading !== null} onChange={(event) => void uploadSectionImage(key, event.target.files?.[0])}/></label>
        </div>)}
      </div>
    </fieldset>}
    {section === "settings" && <fieldset id="social-settings" className="scroll-mt-24">
      <legend className="mb-3 text-sm font-semibold text-slate-800">Official social media and contact links</legend>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {socialFields.map((key) => <label key={key} className="text-sm font-medium capitalize text-slate-700">
          {key === "x" ? "X / Twitter" : key}
          <input className="field mt-2" type="url" maxLength={500} placeholder={`https://${key === "x" ? "x.com" : `${key}.com`}/…`} value={content.socialLinks[key] || ""} onChange={(event) => setContent((current) => ({ ...current, socialLinks: { ...current.socialLinks, [key]: event.target.value } }))} />
        </label>)}
      </div>
    </fieldset>}
    {section === "content" && <fieldset>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <legend className="text-sm font-semibold text-slate-800">Leadership and executives</legend>
        <button type="button" className="btn btn-outline !px-3 !py-2 text-sm" onClick={() => setContent((current) => ({ ...current, executives: [...current.executives, { name: "", title: "", bio: "", imageUrl: "" }] }))}>Add executive</button>
      </div>
      <div className="space-y-4">
        {content.executives.map((person, index) => <div key={`executive-${index}`} className="grid gap-3 rounded-2xl border border-slate-200 p-4 sm:grid-cols-2">
          <label className="text-sm font-medium">Name<input className="field mt-2" maxLength={120} value={person.name} onChange={(event) => setContent((current) => ({ ...current, executives: current.executives.map((item, itemIndex) => itemIndex === index ? { ...item, name: event.target.value } : item) }))}/></label>
          <label className="text-sm font-medium">Role<input className="field mt-2" maxLength={120} value={person.title} onChange={(event) => setContent((current) => ({ ...current, executives: current.executives.map((item, itemIndex) => itemIndex === index ? { ...item, title: event.target.value } : item) }))}/></label>
          <label className="text-sm font-medium sm:col-span-2">Short biography<input className="field mt-2" maxLength={300} value={person.bio} onChange={(event) => setContent((current) => ({ ...current, executives: current.executives.map((item, itemIndex) => itemIndex === index ? { ...item, bio: event.target.value } : item) }))}/></label>
          <label className="text-sm font-medium">Portrait URL (optional)<input className="field mt-2" type="url" maxLength={500} value={person.imageUrl} onChange={(event) => setContent((current) => ({ ...current, executives: current.executives.map((item, itemIndex) => itemIndex === index ? { ...item, imageUrl: event.target.value } : item) }))}/></label>
          <div className="flex items-end"><button type="button" className="text-sm font-medium text-red-700 hover:underline" onClick={() => setContent((current) => ({ ...current, executives: current.executives.filter((_, itemIndex) => itemIndex !== index) }))}>Remove executive</button></div>
        </div>)}
        {content.executives.length === 0 && <p className="text-sm text-slate-500">Add the club’s approved executive names and roles to display the leadership section.</p>}
      </div>
    </fieldset>}
    {section === "content" && <fieldset className="space-y-4">
      <legend className="mb-3 text-sm font-semibold text-slate-800">Club values</legend>
      {content.values.map((value, index) => <div key={`value-${index}`} className="grid gap-3 rounded-2xl border border-slate-200 p-4 sm:grid-cols-2">
        <label className="text-sm font-medium">Value title<input className="field mt-2" maxLength={100} value={value.title} onChange={(event) => setContent((current) => ({ ...current, values: current.values.map((item, itemIndex) => itemIndex === index ? { ...item, title: event.target.value } : item) }))}/></label>
        <label className="text-sm font-medium">Description<input className="field mt-2" maxLength={300} value={value.text} onChange={(event) => setContent((current) => ({ ...current, values: current.values.map((item, itemIndex) => itemIndex === index ? { ...item, text: event.target.value } : item) }))}/></label>
        <button type="button" className="text-left text-sm text-red-700 hover:underline sm:col-span-2" onClick={() => setContent((current) => ({ ...current, values: current.values.filter((_, itemIndex) => itemIndex !== index) }))}>Remove value</button>
      </div>)}
      <button type="button" className="btn btn-outline !px-3 !py-2 text-sm" onClick={() => setContent((current) => ({ ...current, values: [...current.values, { title: "", text: "" }] }))}>Add a club value</button>
    </fieldset>}
    {section === "content" && <fieldset id="quick-links-settings">
      <legend className="mb-3 text-sm font-semibold text-slate-800">Homepage navigation / quick links</legend>
      <div className="space-y-3">
        {content.quickLinks.map((link, index) => <div key={`quick-link-${index}`} className="grid gap-3 sm:grid-cols-[1fr_2fr_auto]">
          <input aria-label={`Quick link ${index + 1} label`} className="field" placeholder="Link label" maxLength={50} value={link.label} onChange={(event) => setContent((current) => ({ ...current, quickLinks: current.quickLinks.map((item, itemIndex) => itemIndex === index ? { ...item, label: event.target.value } : item) }))}/>
          <input aria-label={`Quick link ${index + 1} destination`} className="field" placeholder="/page or #section or https://…" maxLength={500} value={link.href} onChange={(event) => setContent((current) => ({ ...current, quickLinks: current.quickLinks.map((item, itemIndex) => itemIndex === index ? { ...item, href: event.target.value } : item) }))}/>
          <button type="button" className="text-sm text-red-700 hover:underline" onClick={() => setContent((current) => ({ ...current, quickLinks: current.quickLinks.filter((_, itemIndex) => itemIndex !== index) }))}>Remove</button>
        </div>)}
      </div>
      <button type="button" className="btn btn-outline mt-3 !px-3 !py-2 text-sm" onClick={() => setContent((current) => ({ ...current, quickLinks: [...current.quickLinks, { label: "", href: "" }] }))}>Add quick link</button>
      <p className="mt-2 text-xs text-slate-500">Only relative links, section anchors and HTTPS links are published.</p>
    </fieldset>}
    {error && <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>}
    {notice && <p role="status" className="rounded-lg bg-emerald-50 p-3 text-sm text-emerald-800">{notice}</p>}
    <button disabled={saving} className="btn btn-primary disabled:opacity-60"><Save size={16} />{saving ? "Saving…" : "Save and publish"}</button>
  </form>;
}
