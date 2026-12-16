"use client";
import {startAutoRefresh} from "@/lib/auto-refresh";


import Image from "next/image";
import { FormEvent, useEffect, useState } from "react";
import { ImagePlus, Trash2, Video } from "lucide-react";
import { createClient } from "@/lib/supabase/client";

type GalleryItem = { id: string; title: string; caption: string; media_url: string; media_type: "image" | "video"; storage_path: string; created_at: string };

export default function AdminGallery() {
  const [items, setItems] = useState<GalleryItem[]>([]);
  const [file, setFile] = useState<File | null>(null);
  const [title, setTitle] = useState("");
  const [caption, setCaption] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  async function load() {
    const supabase = createClient();
    const { data, error: loadError } = await supabase.from("gallery_media").select("*").order("created_at", { ascending: false });
    if (loadError) throw loadError;
    setItems(data as GalleryItem[]);
  }

  useEffect(() => {
    let mounted = true;
    const stop=startAutoRefresh(async () => {
      try { await load(); }
      catch (failure) { console.error("Unable to load gallery media.", failure); if (mounted) setError("Gallery items could not be loaded."); }
    });
    return () => { mounted = false; stop(); };
  }, []);

  async function upload(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formElement = event.currentTarget;
    if (!file) return;
    const mediaType = file.type.startsWith("video/") ? "video" : "image";
    if (!(file.type.startsWith("image/") || file.type.startsWith("video/"))) {
      setError("Choose an image or video file.");
      return;
    }
    if (file.size > 100 * 1024 * 1024) {
      setError("Files must be no larger than 100 MB.");
      return;
    }
    setBusy(true);
    setError("");
    setNotice("");
    const supabase = createClient();
    const filePath = `${crypto.randomUUID()}-${file.name.replace(/[^a-zA-Z0-9._-]/g, "-")}`;
    try {
      const { data: { user }, error: authError } = await supabase.auth.getUser();
      if (authError || !user) throw authError || new Error("Sign in again to upload media.");
      const { error: uploadError } = await supabase.storage.from("club-media").upload(filePath, file, { contentType: file.type, upsert: false });
      if (uploadError) throw uploadError;
      const { data: { publicUrl } } = supabase.storage.from("club-media").getPublicUrl(filePath);
      const { error: insertError } = await supabase.from("gallery_media").insert({
        title: title.trim(),
        caption: caption.trim(),
        media_url: publicUrl,
        storage_path: filePath,
        media_type: mediaType,
        created_by: user.id
      });
      if (insertError) {
        const { error: cleanupError } = await supabase.storage.from("club-media").remove([filePath]);
        if (cleanupError) console.error("Unable to clean up uploaded media after its gallery record failed.", cleanupError);
        throw insertError;
      }
      setTitle("");
      setCaption("");
      setFile(null);
      formElement.reset();
      setNotice("Media uploaded and published.");
      await load();
    } catch (failure) {
      console.error("Unable to publish gallery media.", failure);
      setError("Upload failed. Check the file and try again.");
    } finally {
      setBusy(false);
    }
  }

  async function remove(item: GalleryItem) {
    if (!window.confirm(`Permanently remove “${item.title}” from the public gallery?`)) return;
    setError("");
    const supabase = createClient();
    try {
      const { error: rowError } = await supabase.from("gallery_media").delete().eq("id", item.id);
      if (rowError) throw rowError;
      const { error: fileError } = await supabase.storage.from("club-media").remove([item.storage_path]);
      if (fileError) console.error("Gallery row removed, but its stored file could not be removed.", fileError);
      setItems((current) => current.filter((row) => row.id !== item.id));
    } catch (failure) {
      console.error("Unable to remove gallery media.", failure);
      setError("The selected media could not be removed.");
    }
  }

  return <div className="space-y-6">
    <form onSubmit={upload} className="grid gap-4 rounded-2xl bg-slate-50 p-5 md:grid-cols-2">
      <label className="text-sm font-medium">Title<input className="field mt-2" required maxLength={160} value={title} onChange={(event) => setTitle(event.target.value)} /></label>
      <label className="text-sm font-medium">Image or video<input className="field mt-2" required type="file" accept="image/jpeg,image/png,image/webp,image/avif,video/mp4,video/webm,video/quicktime" onChange={(event) => setFile(event.target.files?.[0] || null)} /></label>
      <label className="text-sm font-medium md:col-span-2">Caption (optional)<textarea className="field mt-2 min-h-20" maxLength={1000} value={caption} onChange={(event) => setCaption(event.target.value)} /></label>
      <button disabled={busy || !file} className="btn btn-primary w-fit disabled:opacity-60"><ImagePlus size={16} />{busy ? "Uploading…" : "Upload to gallery"}</button>
    </form>
    {error && <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>}
    {notice && <p role="status" className="rounded-lg bg-emerald-50 p-3 text-sm text-emerald-800">{notice}</p>}
    {items.length === 0 ? <p className="rounded-2xl border border-dashed border-slate-300 p-10 text-center text-sm text-slate-500">Your public gallery is ready. Upload a photo or video to get started.</p> : <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {items.map((item) => <article key={item.id} className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
        {item.media_type === "video" ? <video className="aspect-video w-full bg-slate-950 object-cover" src={item.media_url} controls preload="metadata" /> : <div className="relative aspect-video"><Image src={item.media_url} alt={item.title} fill sizes="(min-width: 1024px) 30vw, (min-width: 640px) 45vw, 100vw" className="object-cover" /></div>}
        <div className="p-4"><div className="flex items-start justify-between gap-2"><div><h3 className="font-semibold">{item.title}</h3>{item.caption && <p className="mt-1 text-sm text-slate-500">{item.caption}</p>}</div><button type="button" onClick={() => void remove(item)} aria-label={`Remove ${item.title}`} className="rounded-lg p-2 text-red-700 hover:bg-red-50"><Trash2 size={16} /></button></div>
          {item.media_type === "video" && <span className="mt-3 inline-flex items-center gap-1 text-xs text-slate-500"><Video size={14} /> Video</span>}
        </div>
      </article>)}
    </div>}
  </div>;
}
