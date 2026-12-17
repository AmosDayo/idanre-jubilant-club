import { FolderOpen as PageIcon, BookOpen, History } from "lucide-react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ExternalLink } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import RoleNavigation from "@/components/RoleNavigation";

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
      .order("created_at", { ascending: false }),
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
  const groups = new Map<string, Resource[]>();
  for (const resource of visibleResources) {
    if (category && resource.category !== category) continue;
    if (
      q &&
      ![resource.title, resource.category, resource.description]
        .join(" ")
        .toLowerCase()
        .includes(q.toLowerCase())
    )
      continue;
    groups.set(resource.category, [
      ...(groups.get(resource.category) || []),
      resource,
    ]);
  }

  return (
    <>
      
      <RoleNavigation userId={user.id} role={profile.role} />
      <main className="min-h-screen bg-[#f7f7f2]">
        <div className="mx-auto max-w-5xl px-5 py-10">
          <div className="portal-hero">
            {constitutionOnly?<BookOpen size={25}/>:<PageIcon size={25} />}
            <h1 className="serif text-4xl text-[#102b3f]">
              {constitutionOnly ? "Club constitution" : "Document library"}
            </h1>
          </div>
          <p className="mt-2 text-slate-600">
            {constitutionOnly ? "Read the club constitution and access previously published versions." : "Browse club documents, policies, forms and other resources shared with members."}
          </p>
          {constitutionOnly ? <section className="panel mt-6 rounded-2xl p-5"><div className="flex items-center gap-3"><BookOpen size={24}/><div><h2 className="font-semibold">Governing documents</h2><p className="text-sm">Open the current published constitution below. Earlier versions remain available in the archive.</p></div></div></section> : <form className="mt-6 flex flex-wrap gap-3">
            <input
              aria-label="Find documents"
              type="search"
              className="field flex-1"
              placeholder="Search title or description"
              name="q"
              defaultValue={q}
            />
            <select
              aria-label="Category"
              className="rounded-xl border p-3"
              name="category"
              defaultValue={category}
            >
              <option value="">All categories</option>
              {Array.from(
                new Set(visibleResources.map((d) => d.category)),
              ).map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
            <button className="btn btn-primary">Search</button>
            <Link className="btn btn-outline" href="/resources">
              Reset
            </Link>
          </form>}
          <div className="mt-8 space-y-8">
            {Array.from(groups.entries()).map(([category, items]) => (
              <section key={category}>
                <h2 className="serif mb-4 text-2xl text-[#102b3f]">
                  {category}
                </h2>
                <ul className="divide-y divide-slate-100 rounded-2xl border border-slate-200 bg-white px-5">
                  {items
                    .filter(
                      (x, i) =>
                        items.findIndex((t) => t.title === x.title) === i,
                    )
                    .map((item) => (
                      <li
                        key={item.id}
                        className="flex flex-wrap items-center justify-between gap-4 py-5"
                      >
                        <div className="min-w-0">
                          <h3 className="font-semibold text-[#102b3f]">
                            {item.title}
                          </h3>
                          <small>
                            Published {item.created_at.slice(0, 10)}
                          </small>
                          {item.description && (
                            <p className="mt-1 text-sm leading-6 text-slate-600">
                              {item.description}
                            </p>
                          )}
                          {items.some(
                            (x) => x.title === item.title && x.id !== item.id,
                          ) && (
                            <details className="mt-3">
                              <summary className="cursor-pointer text-sm font-semibold">
                                <span className="inline-flex items-center gap-2"><History size={15}/>Previous versions</span>
                              </summary>
                              {items
                                .filter(
                                  (x) =>
                                    x.title === item.title && x.id !== item.id,
                                )
                                .map((x) => (
                                  <a
                                    key={x.id}
                                    className="block py-2 underline"
                                    href={x.url}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                  >
                                    {x.created_at.slice(0, 10)} ·{" "}
                                    {x.description || x.title}
                                  </a>
                                ))}
                            </details>
                          )}
                        </div>
                        <a
                          href={item.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="btn btn-outline min-h-11 shrink-0"
                        >
                          Open
                          <ExternalLink size={15} />
                        </a>
                      </li>
                    ))}
                </ul>
              </section>
            ))}
            {!groups.size && (
              <p className="panel px-5 py-12 text-center text-sm text-slate-600">
                {constitutionOnly ? "No constitution has been published yet." : "No matching documents."}
              </p>
            )}
          </div>
        </div>
      </main>
    </>
  );
}

