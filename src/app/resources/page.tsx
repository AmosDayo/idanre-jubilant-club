import { FolderOpen as PageIcon } from "lucide-react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ExternalLink } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import RoleNavigation from "@/components/RoleNavigation";
import SignOutButton from "@/components/SignOutButton";

type Resource = {
  id: string;
  title: string;
  description: string;
  category: string;
  created_at: string;
  url: string;
};

export default async function MemberResourcesPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; category?: string }>;
}) {
  const params = await searchParams,
    q = String(params.q || "").trim(),
    category = String(params.category || "");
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
  const groups = new Map<string, Resource[]>();
  for (const resource of (resources || []) as Resource[]) {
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
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-5 py-4">
          <Link href="/" className="serif text-xl text-[#102b3f]">
            Idanre Jubilant Club
          </Link>
          <SignOutButton />
        </div>
      </header>
      <RoleNavigation userId={user.id} role={profile.role} />
      <main className="min-h-screen bg-[#f7f7f2]">
        <div className="mx-auto max-w-5xl px-5 py-10">
          <div className="portal-hero">
            <PageIcon size={25} />
            <h1 className="serif text-4xl text-[#102b3f]">
              Documents & resources
            </h1>
          </div>
          <p className="mt-2 text-slate-600">
            Club documents, helpful forms, and links shared with members.
          </p>
          <form className="mt-6 flex flex-wrap gap-3">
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
                new Set((resources || []).map((d) => d.category)),
              ).map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
            <button className="btn btn-primary">Search</button>
            <Link className="btn btn-outline" href="/resources">
              Reset
            </Link>
          </form>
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
                                Previous versions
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
                No matching documents.
              </p>
            )}
          </div>
        </div>
      </main>
    </>
  );
}
