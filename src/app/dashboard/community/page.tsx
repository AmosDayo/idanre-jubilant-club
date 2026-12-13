import { createClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";
import RoleNavigation from "@/components/RoleNavigation";
import Birthdays from "./Birthdays";
export default async function Community() {
  const db = await createClient();
  const {
    data: { user },
  } = await db.auth.getUser();
  if (!user) redirect("/login");
  const { data: p } = await db
    .from("profiles")
    .select("full_name,membership_status,role,join_date")
    .eq("id", user.id)
    .single();
  if (!p || !(await db.rpc("finance_allowed")).data)
    redirect(p?.role === "admin" ? "/admin-security" : "/dashboard");
  const { count } = await db
    .from("event_attendance")
    .select("id", { head: true, count: "exact" })
    .eq("member_id", user.id);
  return (
    <>
      <RoleNavigation role={p.role} userId={user.id} />
      <main className="mx-auto max-w-4xl space-y-6 px-5 py-10">
        <header className="rounded-3xl bg-[#102b3f] p-8 text-white">
          <h1 className="serif text-4xl">{p.full_name}</h1>
          <p className="mt-3">
            Membership · {p.membership_status}
            {p.join_date && " · Joined " + p.join_date}
          </p>
        </header>
        <section id="attendance" className="rounded-2xl bg-white p-6">
          <h2 className="text-xl font-bold">My attendance</h2>
          <p>Events attended · {count ?? "Unavailable"}</p>
          <a className="underline" href="/events">
            Upcoming events and RSVPs
          </a>
        </section>
        <Birthdays />
      </main>
    </>
  );
}
