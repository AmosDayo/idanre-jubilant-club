import Link from "next/link";
import { redirect } from "next/navigation";
import { ExternalLink } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import RoleNavigation from "@/components/RoleNavigation";
import SignOutButton from "@/components/SignOutButton";

type Resource = { id: string; title: string; description: string; category: string; url: string };

export default async function MemberResourcesPage() {
  const supabase = await createClient();
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) redirect("/login");
  const [{ data: profile, error: profileError }, { data: resources, error: resourcesError }] = await Promise.all([
    supabase.from("profiles").select("role").eq("id", user.id).single(),
    supabase.from("club_resources").select("id,title,description,category,url").order("category").order("title")
  ]);
  if (profileError || resourcesError) {
    console.error("Unable to load member resources.", { profileError, resourcesError });
    throw new Error("Unable to load the club resource library.");
  }
  const groups = new Map<string, Resource[]>();
  for (const resource of (resources || []) as Resource[]) {
    groups.set(resource.category, [...(groups.get(resource.category) || []), resource]);
  }

  return <>
    <header className="border-b border-slate-200 bg-white"><div className="mx-auto flex max-w-7xl items-center justify-between px-5 py-4"><Link href="/" className="serif text-xl text-[#102b3f]">Idanre Jubilant Club</Link><SignOutButton/></div></header>
    <RoleNavigation userId={user.id} role={profile.role}/>
    <main className="min-h-screen bg-[#f7f7f2]"><div className="mx-auto max-w-5xl px-5 py-10">
      <h1 className="serif text-4xl text-[#102b3f]">Member resources</h1>
      <p className="mt-2 text-slate-600">Club documents, helpful forms, and links shared with members.</p>
      <div className="mt-8 space-y-8">{Array.from(groups.entries()).map(([category, items]) => <section key={category}>
        <h2 className="serif mb-4 text-2xl text-[#102b3f]">{category}</h2>
        <ul className="divide-y divide-slate-100 rounded-2xl border border-slate-200 bg-white px-5">
          {items.map((item) => <li key={item.id} className="flex flex-wrap items-center justify-between gap-4 py-5">
            <div className="min-w-0"><h3 className="font-semibold text-[#102b3f]">{item.title}</h3>{item.description && <p className="mt-1 text-sm leading-6 text-slate-600">{item.description}</p>}</div>
            <a href={item.url} target="_blank" rel="noopener noreferrer" className="btn btn-outline min-h-11 shrink-0">Open<ExternalLink size={15}/></a>
          </li>)}
        </ul>
      </section>)}
      {!resources?.length && <p className="panel px-5 py-12 text-center text-sm text-slate-600">The club resource library is empty for now.</p>}</div>
    </div></main>
  </>;
}
