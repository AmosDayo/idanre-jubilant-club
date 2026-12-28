import { BookOpen, ExternalLink, FileText, FolderOpen, History, Search } from "lucide-react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import RoleNavigation from "@/components/RoleNavigation";
import {safeResourceUrl} from "@/lib/member-experience.mjs";
import "../member-experience.css";

type Resource = {
  id: string;
  title: string;
  description: string;
  category: string;
  created_at: string;
  url: string;
};

export async function ResourceWorkspace({
  searchParams,
  constitutionOnly = false,
}: {
  searchParams: Promise<{ q?: string; category?: string }>;
  constitutionOnly?: boolean;
}) {
  const params = await searchParams,
    q = String(params.q || "").trim(),
    category = String(params.category || "");
  if (!constitutionOnly && q.toLowerCase() === "constitution" && !category) redirect("/resources/constitution");
  const supabase = await createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();
  if (authError || !user) redirect("/login");
  const [
    { data: profile, error: profileError },
    { data: resources, error: resourcesError },
  ] = await Promise.all([
    supabase.from("profiles").select("role").eq("id", user.id).single(),
    supabase
      .from("club_resources")
      .select("id,title,description,category,url,created_at")
      .order("category")
      .order("created_at", { ascending: false }).order("id"),
  ]);
  if (profileError || resourcesError) {
    console.error("Unable to load member resources.", {
      profileError,
      resourcesError,
    });
    throw new Error("Unable to load the club resource library.");
  }
  const isConstitution = (r: Resource) => r.category.trim().toLowerCase() === "constitution" || /\bconstitution\b/i.test(r.title);
  const visibleResources = ((resources || []) as Resource[]).filter(r => isConstitution(r) === constitutionOnly);
  const categories = Array.from(new Set(visibleResources.map(resource => resource.category)));
  const titles = new Map<string, Resource[]>();
  for (const resource of visibleResources) {
    const key = JSON.stringify([resource.category, resource.title]);
    const versions = titles.get(key);
    if (versions) versions.push(resource);
    else titles.set(key, [resource]);
  }

  const groups = new Map<string, Resource[][]>();
  const term = q.toLowerCase();
  for (const versions of titles.values()) {
    const [current] = versions;
    if (category && current.category !== category) continue;
    if (term && !versions.some(version =>
      [version.title, version.category, version.description].join(" ").toLowerCase().includes(term),
    )) continue;
    const documents = groups.get(current.category);
    if (documents) documents.push(versions);
    else groups.set(current.category, [versions]);
  }
  const total = Array.from(groups.values()).reduce((count, items) => count + items.length, 0);
  const HeroIcon = constitutionOnly ? BookOpen : FolderOpen;

  return (
    <>
      <RoleNavigation userId={user.id} role={profile.role} />
      <main id="main-content" tabIndex={-1} className="club-workspace mx-resource mx-auto max-w-6xl px-4 py-7 pb-28 sm:px-6 sm:py-10">
        <header className="club-workspace-hero">
          <div><span className="mx-kicker">IDANRE JUBILANT CLUB · RESOURCES</span>
            <h1>{constitutionOnly ? "Club constitution" : "Document library"}</h1>
            <p>{constitutionOnly
              ? "Read the latest constitution and open previous versions from the archive."
              : "Find club policies, forms, and other documents shared with members."}</p>
          </div>
          <span className="club-workspace-emblem"><HeroIcon size={34} aria-hidden="true" /></span>
        </header>
        <nav aria-label="Document centre" className="club-workspace-tabs">
          <Link href="/resources" aria-current={constitutionOnly ? undefined : "page"}><FolderOpen size={18} aria-hidden="true" /> Document library</Link>
          <Link href="/resources/constitution" aria-current={constitutionOnly ? "page" : undefined}><BookOpen size={18} aria-hidden="true" /> Constitution</Link>
        </nav>
        <section className="mx-metrics" aria-label="Document summary">{[["Current documents",titles.size],["Categories",categories.length],["Archived versions",Math.max(0,visibleResources.length-titles.size)]].map(([label,value])=><article key={label} className="mx-panel"><span>{label}</span><strong>{value}</strong></article>)}</section>
        {!constitutionOnly && (
          <form action="/resources" method="get" className="document-filters club-workspace-card">
            <label>
              Search documents
              <input className="field" type="search" placeholder="Title or description" name="q" defaultValue={q} />
            </label>
            <label>
              Category
              <select className="field" name="category" defaultValue={category}>
                <option value="">All categories</option>
                {categories.map(name => <option key={name} value={name}>{name || "Uncategorised"} ({Array.from(titles.values()).filter(versions=>versions[0].category===name).length})</option>)}
              </select>
            </label>
            <div className="document-filter-actions">
              <button className="btn btn-primary"><Search size={16} aria-hidden="true" /> Search</button>
              {(q || category) && <Link className="btn btn-outline" href="/resources">Reset</Link>}
            </div>
          </form>
        )}
        <div className="club-workspace-heading">
          <h2>{constitutionOnly ? "Governing documents" : "Browse documents"}</h2>
          <span>{total} {total === 1 ? "document" : "documents"}</span>
        </div>
        {!total && (
          <section className="club-workspace-empty">
            <FolderOpen size={28} aria-hidden="true" />
            <h3>{constitutionOnly ? "No constitution published yet" : q || category ? "No matching documents" : "No documents published yet"}</h3>
            {!constitutionOnly && (q || category) && <Link className="btn btn-outline" href="/resources">Clear search</Link>}
          </section>
        )}
        {Array.from(groups.entries()).map(([name, items]) => (
          <section key={name} className="document-group">
            <h3>{name || "Uncategorised"}</h3>
            <ul className="document-grid">
              {items.map(([current, ...previous]) => (
                <li key={current.id} className="club-workspace-card document-card">
                  <div className="document-card-heading">
                    <span className="document-icon"><FileText size={22} aria-hidden="true" /></span>
                    <div>
                      <h4>{current.title}</h4>
                      <p><span className="mx-label">Latest listed version</span> · Published <time dateTime={current.created_at}>{current.created_at.slice(0, 10)}</time></p>
                    </div>
                  </div>
                  {current.description && <p className="document-description">{current.description}</p>}
                  {safeResourceUrl(current.url)?<a href={safeResourceUrl(current.url)!} target="_blank" rel="noopener noreferrer"
                    className="btn btn-primary document-open" aria-label={`Open document: ${current.title}`}>
                    Open document <ExternalLink size={15} aria-hidden="true" />
                  </a>:<p role="status">Document link unavailable or insecure. Contact the club office.</p>}
                  {previous.length > 0 && (
                    <details className="document-archive">
                      <summary><History size={16} aria-hidden="true" /> Previous versions ({previous.length})</summary>
                      <ul>
                        {previous.map(version => (
                          <li key={version.id}>
                            {safeResourceUrl(version.url)?<a href={safeResourceUrl(version.url)!} target="_blank" rel="noopener noreferrer">
                              <time dateTime={version.created_at}>{version.created_at.slice(0, 10)}</time> · {version.description || version.title}
                            </a>:<span>Archived version · {version.created_at.slice(0,10)} · Link unavailable</span>}
                          </li>
                        ))}
                      </ul>
                    </details>
                  )}
                </li>
              ))}
            </ul>
          </section>
        ))}
      </main>
    </>
  );
}
