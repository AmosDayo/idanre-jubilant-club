import { Newspaper as PageIcon } from "lucide-react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import RoleNavigation from "@/components/RoleNavigation";
import SignOutButton from "@/components/SignOutButton";

type Announcement = {
  id: string;
  title: string;
  body: string;
  published_at: string;
};

export default async function MemberUpdatesPage() {
  const supabase = await createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();
  if (authError || !user) redirect("/login");
  const [
    { data: profile, error: profileError },
    { data: announcements, error: announcementsError },
  ] = await Promise.all([
    supabase.from("profiles").select("role").eq("id", user.id).single(),
    supabase
      .from("announcements")
      .select("id,title,body,published_at")
      .order("published_at", { ascending: false })
      .limit(100),
  ]);
  if (profileError || announcementsError) {
    console.error("Unable to load member announcements.", {
      profileError,
      announcementsError,
    });
    throw new Error("Unable to load club updates.");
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
        <div className="mx-auto max-w-4xl px-5 py-10">
          <div className="portal-hero">
            <PageIcon size={25} />
            <h1 className="serif text-4xl text-[#102b3f]">Club updates</h1>
          </div>
          <p className="mt-2 text-slate-600">
            Announcements and important notes from the club.
          </p>
          <section className="panel mt-7 divide-y divide-slate-100 p-5 sm:p-8">
            {((announcements || []) as Announcement[]).map((item) => (
              <article key={item.id} className="py-5 first:pt-0 last:pb-0">
                <h2 className="serif text-2xl text-[#102b3f]">{item.title}</h2>
                <time
                  dateTime={item.published_at}
                  className="mt-2 block text-xs text-slate-600"
                >
                  {new Date(item.published_at).toLocaleString("en-NG", {
                    dateStyle: "long",
                    timeStyle: "short",
                  })}
                </time>
                <p className="mt-4 whitespace-pre-wrap text-sm leading-7 text-slate-700">
                  {item.body}
                </p>
              </article>
            ))}
            {!announcements?.length && (
              <p className="py-10 text-center text-sm text-slate-600">
                There are no announcements yet.
              </p>
            )}
          </section>
        </div>
      </main>
    </>
  );
}
