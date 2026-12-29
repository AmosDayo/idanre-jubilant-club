"use client";
import {startAutoRefresh} from "@/lib/auto-refresh";


import { FormEvent, useEffect, useState } from "react";
import { ExternalLink, Trash2 } from "lucide-react";
import { createClient } from "@/lib/supabase/client";

type Resource = {
  id: string;
  title: string;
  description: string;
  category: string;
  url: string;
  created_at: string;
};
type Draft = {
  title: string;
  description: string;
  category: string;
  url: string;
};
const emptyDraft: Draft = {
  title: "",
  description: "",
  category: "General",
  url: "",
};
const categories = [
  "General",
  "Forms",
  "Governance",
  "Constitution",
  "Financial statements",
  "Annual reports",
  "Policies",
  "Meeting documents",
  "Projects",
];

function validResourceUrl(value: string) {
  try {
    const url = new URL(value);
    return (
      (url.protocol === "https:" || url.protocol === "http:") &&
      !url.username &&
      !url.password
    );
  } catch {
    return false;
  }
}

export default function AdminResources() {
  const [items, setItems] = useState<Resource[]>([]);
  const [draft, setDraft] = useState(emptyDraft);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const supabase = createClient();
        const { data, error: loadError } = await supabase
          .from("club_resources")
          .select("id,title,description,category,url,created_at")
          .order("category")
          .order("title");
        if (loadError) throw loadError;
        if (active) setItems(data as Resource[]);
      } catch (failure) {
        console.error("Unable to load club resources.", failure);
        if (active) setError("Resources could not be loaded.");
      }
    }
    void load();
    return () => {
      active = false;
    };
  }, []);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setNotice("");
    if (!validResourceUrl(draft.url.trim())) {
      setError("Enter a valid http or https link.");
      return;
    }
    setSaving(true);
    const supabase = createClient();
    try {
      const {
        data: { user },
        error: authError,
      } = await supabase.auth.getUser();
      if (authError || !user)
        throw authError || new Error("Sign in again to manage resources.");
      const values = {
        title: draft.title.trim(),
        description: draft.description.trim(),
        category: draft.category,
        url: draft.url.trim(),
      };
      let saved: Resource;
      if (editingId) {
        const { data, error: saveError } = await supabase
          .from("club_resources")
          .update(values)
          .eq("id", editingId)
          .select("id,title,description,category,url,created_at")
          .single();
        if (saveError) throw saveError;
        saved = data as Resource;
      } else {
        const { data, error: saveError } = await supabase
          .from("club_resources")
          .insert({ ...values, created_by: user.id })
          .select("id,title,description,category,url,created_at")
          .single();
        if (saveError) throw saveError;
        saved = data as Resource;
      }
      setItems((current) =>
        editingId
          ? current.map((item) => (item.id === saved.id ? saved : item))
          : [...current, saved],
      );
      setDraft(emptyDraft);
      setEditingId(null);
      setNotice("Resource saved for members.");
    } catch (failure) {
      console.error("Unable to save club resource.", failure);
      setError("The resource could not be saved.");
    } finally {
      setSaving(false);
    }
  }

  async function remove(resource: Resource) {
    if (!window.confirm(`Remove “${resource.title}” from the member library?`))
      return;
    setError("");
    try {
      const supabase = createClient();
      const { error: deleteError } = await supabase
        .from("club_resources")
        .delete()
        .eq("id", resource.id);
      if (deleteError) throw deleteError;
      setItems((current) => current.filter((item) => item.id !== resource.id));
      if (editingId === resource.id) {
        setEditingId(null);
        setDraft(emptyDraft);
      }
    } catch (failure) {
      console.error("Unable to remove club resource.", failure);
      setError("The resource could not be removed.");
    }
  }

  return (
    <div className="grid gap-6 lg:grid-cols-[.8fr_1.2fr]">
      <form onSubmit={save} className="space-y-4 rounded-2xl bg-slate-50 p-5">
        <h2 className="serif text-2xl text-[#102b3f]">
          {editingId ? "Edit resource" : "Add a resource"}
        </h2>
        <label className="block text-sm font-medium">
          Title
          <input
            required
            maxLength={160}
            className="field mt-2"
            value={draft.title}
            onChange={(event) =>
              setDraft((current) => ({ ...current, title: event.target.value }))
            }
          />
        </label>
        <label className="block text-sm font-medium">
          Category
          <select
            className="field mt-2"
            value={draft.category}
            onChange={(event) =>
              setDraft((current) => ({
                ...current,
                category: event.target.value,
              }))
            }
          >
            {categories.map((category) => (
              <option key={category}>{category}</option>
            ))}
          </select>
        </label>
        <label className="block text-sm font-medium">
          Link
          <input
            required
            type="url"
            maxLength={2000}
            placeholder="https://"
            className="field mt-2"
            value={draft.url}
            onChange={(event) =>
              setDraft((current) => ({ ...current, url: event.target.value }))
            }
          />
        </label>
        <label className="block text-sm font-medium">
          Description
          <textarea
            maxLength={600}
            className="field mt-2 min-h-24"
            value={draft.description}
            onChange={(event) =>
              setDraft((current) => ({
                ...current,
                description: event.target.value,
              }))
            }
          />
        </label>
        {error && (
          <p role="alert" className="text-sm text-red-700">
            {error}
          </p>
        )}
        {notice && (
          <p role="status" className="text-sm text-emerald-800">
            {notice}
          </p>
        )}
        <div className="flex gap-2">
          <button
            disabled={saving}
            className="btn btn-primary disabled:opacity-60"
          >
            {saving ? "Saving…" : editingId ? "Save resource" : "Add resource"}
          </button>
          {editingId && (
            <button
              type="button"
              className="btn btn-outline"
              onClick={() => {
                setEditingId(null);
                setDraft(emptyDraft);
              }}
            >
              Cancel
            </button>
          )}
        </div>
      </form>
      <div className="space-y-3">
        {!items.length && (
          <p className="rounded-2xl border border-dashed border-slate-300 p-8 text-center text-sm text-slate-600">
            No resources have been added to the member library.
          </p>
        )}
        {items.map((item) => (
          <article
            key={item.id}
            className="flex flex-wrap items-start justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-5"
          >
            <div className="min-w-0">
              <span className="text-xs font-semibold uppercase tracking-wide text-[#075e4b]">
                {item.category}
              </span>
              <h3 className="mt-1 font-semibold text-[#102b3f]">
                {item.title}
              </h3>
              {item.description && (
                <p className="mt-2 text-sm leading-6 text-slate-600">
                  {item.description}
                </p>
              )}
              <a
                href={item.url}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-3 inline-flex items-center gap-2 text-sm font-semibold text-[#075e4b] hover:underline"
              >
                Open resource
                <ExternalLink size={15} />
              </a>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                className="btn btn-outline !px-3 !py-2 text-sm"
                onClick={() => {
                  setEditingId(item.id);
                  setDraft({
                    title: item.title,
                    description: item.description,
                    category: item.category,
                    url: item.url,
                  });
                }}
              >
                Edit
              </button>
              <button
                type="button"
                className="btn btn-outline"
                onClick={() => {
                  setEditingId(null);
                  setDraft({
                    title: item.title,
                    category: item.category,
                    description: item.description,
                    url: "",
                  });
                  setNotice(
                    "Publish a new link with the same title and category to preserve the previous version.",
                  );
                  const pageRoot=document.getElementById("ijc-page-root");
                  if(pageRoot&&window.matchMedia("(max-width:1049px)").matches&&document.documentElement.dataset.ijcPortalShell==="true")pageRoot.scrollTo({top:0,behavior:"smooth"});
                  else window.scrollTo({ top: 0, behavior: "smooth" });
                }}
              >
                New version
              </button>
              <button
                type="button"
                aria-label={`Remove ${item.title}`}
                className="rounded-xl p-2 text-red-700 hover:bg-red-50"
                onClick={() => void remove(item)}
              >
                <Trash2 size={16} />
              </button>
            </div>
          </article>
        ))}
      </div>
    </div>
  );
}
